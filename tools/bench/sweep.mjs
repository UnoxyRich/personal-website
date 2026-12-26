// Pair the Cycles frames from reference.py with the browser renderer at the
// same poses. Start npm run dev, then run:
//   node tools/bench/sweep.mjs http://127.0.0.1:5173/ <run directory>
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { gardenURL } from '../garden-url.mjs'
import { PNG } from 'pngjs'

const [url, out] = process.argv.slice(2)
const read = name => readFileSync(join(out, name))
const write = (name, bytes) => writeFileSync(join(out, name), bytes)
const { poses, width, height, ...reference } = JSON.parse(read('poses.json'))
const target = [-40, -20, -10, -5, 0, 5, 10, 20, 40]
assert.equal(width, 1068)
assert.equal(height, 720)

function pixels(name) {
  const image = PNG.sync.read(read(name))
  assert.equal(image.width, width)
  assert.equal(image.height, height)
  return image.data
}

// Score the uncompressed RGB frames. Each channel contributes equally.
// Compare with a control that always displays the original centre frame.
function score(a, b) {
  let total = 0, squares = 0
  const size = 3 * width * height
  for (let i = 0; i < a.length; i += 4) {
    for (let k = 0; k < 3; k++) {
      const diff = a[i+k] - b[i+k]
      total += Math.abs(diff)
      squares += diff * diff
    }
  }
  return {
    mae: +(total / size).toFixed(4),
    psnr: squares ? +(10 * Math.log10(255 ** 2 * size / squares)).toFixed(3) : null,
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  await page.goto(await gardenURL(page, url), {waitUntil: 'networkidle'})
  await page.waitForFunction(() => window.ready && window.stage?.learned, null, {timeout: 60000})
  const details = await page.evaluate(() => {
    // Stop the story clock. Freeze the wind, water phase and grain. Every
    // camera uses the same set of meshes, light maps and sampling settings.
    window.debug.hold = true
    stage.use(2)
    stage.resize(innerWidth, innerHeight, 1)
    stage.still = 1
    stage.time = 0
    return { triangles: stage.drawn, textures: stage.shared.uRoom.value.image.width, quality: stage.level }
  })
  const centre = pixels('cycles-+0.png')
  const rows = []
  for (const { key, xCm } of poses.filter(p => p.key !== 'repeat').sort((a, b) => a.xCm - b.xCm)) {
    const encoded = await page.evaluate(cm => {
      const view = look(7.5, { x: 0, y: 0, width: innerWidth, height: innerHeight,
        ratio: 1, line: 0, loose: 0, spin: 0, still: true })
      view.lens.eye.x += cm / 100
      view.lens.aim.x += cm / 100
      view.split = -1
      view.vignette = 0
      view.scrim = [0, 0, 0, 0]
      stage.draw(view, 0)
      return stage.canvas.toDataURL('image/png').split(',')[1]
    }, xCm)
    write('web-' + key + '.png', Buffer.from(encoded, 'base64'))
    const expected = pixels('cycles-' + key + '.png')
    rows.push({ xCm, web: score(expected, pixels('web-' + key + '.png')), flat: score(expected, centre) })
  }
  console.table(rows.map(r => ({ xCm:r.xCm, webMAE:r.web.mae, webPSNR:r.web.psnr, flatMAE:r.flat.mae })))
  assert.deepEqual(rows.map(r => r.xCm), target, 'Wait for all nine camera positions before scoring')
  const repeat = score(pixels('cycles-repeat.png'), centre)
  const result = {
    width, height, reference, browser: { chrome: browser.version(), ...details },
    description: 'Horizontal offsets in centimetres from the original camera. Same lens and direction. Mean absolute error in 8-bit RGB levels and PSNR in dB. The flat control reuses the centre Cycles image. Repeat uses a second Cycles seed at the centre.',
    repeat, rows,
  }
  write('sweep.json', JSON.stringify(result, null, 2) + '\n')
} finally {
  await browser.close()
}
