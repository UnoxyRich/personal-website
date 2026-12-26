// Compare two development servers on previously unseen views or a camera move.
// node tools/bench/validation.mjs <baseline-url> <candidate-url> <validation-dir>
// Generate the validation directory first with reference.py in validation or motion mode.
import { chromium } from 'playwright-core'
import { gardenURL } from '../garden-url.mjs'
import { PNG } from 'pngjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const [before, after, dir] = process.argv.slice(2)
const { poses, ...reference } = JSON.parse(readFileSync(join(dir, 'poses.json')))
const { width, height } = reference
const sequence = reference.fps === 24
assert.equal(poses.length, sequence ? 48 : 8)
if (sequence) {
  assert.ok(poses.every((p, i) => p.key === String(i).padStart(3, '0') && p.seed === reference.seed))
} else {
  assert.ok(poses.every(p => p.yCm && p.zCm && p.xCm))
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
async function prepare(url) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  await page.goto(await gardenURL(page, url), { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.ready && window.stage?.learned, null, { timeout: 60000 })
  const settings = await page.evaluate(poses => {
    debug.hold = true
    stage.use(2)
    stage.resize(innerWidth, innerHeight, 1)
    stage.still = 1
    stage.time = 0
    // eye and aim in look() share temporaries, so clone them once per pose.
    window.views = poses.map(({ xCm, yCm, zCm }) => {
      const v = look(7.5, { x: 0, y: 0, width: innerWidth, height: innerHeight, ratio: 1, spin: 0, still: true, line: 0, loose: 0 })
      for (const name of ['eye', 'aim']) {
        const p = v.lens[name].clone()
        v.lens[name] = p.set(p.x + xCm / 100, p.y + yCm / 100, p.z + zCm / 100)
      }
      return { ...v, split: -1, vignette: 0, scrim: [0, 0, 0, 0] }
    })
    const gl = stage.renderer.getContext()
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    const pixel = new Uint8Array(4)
    window.batch = repeats => {
      for (const view of views) stage.draw(view, 0)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const start = performance.now()
      for (let r = 0; r < repeats; r++) for (const view of views) stage.draw(view, 0)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const elapsed = performance.now() - start
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('WebGL run failed')
      return +(elapsed / (repeats * views.length)).toFixed(4)
    }
    return { gpu, triangles: stage.drawn, textureWidth: stage.shared.uRoom.value.image.width, quality: stage.level }
  }, poses)
  return { page, settings }
}
const mean = numbers => numbers.reduce((a, b) => a + b) / numbers.length
const median = numbers => {
  const xs = numbers.slice().sort((a, b) => a - b)
  return (xs[(xs.length - 1) >> 1] + xs[xs.length >> 1]) / 2
}
const reduction = (a, b) => +((1 - b / a) * 100).toFixed(2)
function decode(bytes) {
  const png = PNG.sync.read(bytes)
  assert.equal(png.width, width)
  assert.equal(png.height, height)
  return png.data
}
async function capture(page, i, name) {
  const encoded = await page.evaluate(i => {
    stage.draw(views[i], 0)
    return stage.canvas.toDataURL('image/png').split(',')[1]
  }, i)
  const bytes = Buffer.from(encoded, 'base64')
  writeFileSync(join(dir, name + '-' + poses[i].key + '.png'), bytes)
  return decode(bytes)
}

// Compare changes at fixed screen coordinates. This measures differences in
// frame deltas, which also reflect camera motion, spatial errors and sampling noise.
function score(pixels, target, lastPixels, lastTarget) {
  const n = width * height * 3
  let error = 0, change = 0
  for (let j = 0; j < target.length; j += 4) {
    for (let k = j; k < j + 3; k++) {
      const delta = pixels[k] - target[k]
      error += Math.abs(delta)
      if (lastPixels) change += Math.abs(delta - (lastPixels[k] - lastTarget[k]))
    }
  }
  return { mae: +(error / n).toFixed(4), change: lastPixels ? +(change / n).toFixed(4) : null }
}
async function compare() {
  const original = await prepare(before)
  const revised = await prepare(after)
  assert.deepEqual(original.settings, revised.settings)
  const pages = { before: original.page, after: revised.page }
  const rows = []
  let last
  for (const [i, { key, xCm, yCm, zCm }] of poses.entries()) {
    const cycle = decode(readFileSync(join(dir, 'cycles-' + key + '.png')))
    const pair = {
      before: await capture(pages.before, i, 'before'),
      after: await capture(pages.after, i, 'after'),
      cycle,
    }
    const a = score(pair.before, cycle, last?.before, last?.cycle)
    const b = score(pair.after, cycle, last?.after, last?.cycle)
    const row = { xCm, yCm, zCm, before: a.mae, after: b.mae }
    if (sequence) {
      Object.assign(row, { frame: i, changeBefore: a.change, changeAfter: b.change })
      last = pair
    }
    rows.push(row)
  }
  if (sequence) {
    const average = (key, omitFirst = false) => +mean(rows.slice(omitFirst ? 1 : 0).map(r => r[key])).toFixed(5)
    const report = {
      reference, browser: { chrome: browser.version(), ...original.settings },
      description: 'Camera motion only. X, Y and Z offsets in cm are positive right, up, back. Mean absolute RGB error and absolute error in signed RGB frame changes at fixed pixels, measured before compression. The first frame has no previous image. These are not perceptual scores.',
      frameCount: rows.length,
      error: { before: average('before'), after: average('after') },
      change: { before: average('changeBefore', true), after: average('changeAfter', true) },
      rows,
    }
    writeFileSync(join(dir, 'motion.json'), JSON.stringify(report, null, 2) + '\n')
    console.log('Frame error', report.error, 'Change error', report.change)
    return
  }
  const framesPerBatch = 64
  const timings = { before: [], after: [] }
  // Both renderers get the same number of turns in first and second place.
  // Every recorded batch begins with one extra untimed pass over all poses.
  for (const page of Object.values(pages)) await page.evaluate(() => batch(3))
  for (let i = 0; i < 16; i++) {
    for (const key of i % 2 ? ['after', 'before'] : ['before', 'after']) {
      await pages[key].bringToFront()
      const ms = await pages[key].evaluate(count => batch(count), framesPerBatch / poses.length)
      timings[key].push(ms)
    }
  }
  const a = mean(rows.map(r => r.before)), b = mean(rows.map(r => r.after))
  const report = {
    reference, browser: { chrome: browser.version(), ...original.settings },
    description: 'Eight additional camera positions. Offsets in cm, positive right, up, back. Same 8-bit RGB mean absolute error over every channel and pixel. Original and revised WebGL frames use the same reference for each pose.',
    error: { rows, meanBefore: +a.toFixed(5), meanAfter: +b.toFixed(5), reductionPercent: reduction(a, b) },
    time: {
      description: 'Median wall time per draw, in ms, over 16 alternating batches per renderer. Each batch draws 64 frames and ends with a synchronous 1-pixel read. Includes JavaScript, GPU work and sync. Excludes browser presentation and game logic. These are batch averages, not latency percentiles.',
      framesPerBatch, batches: timings, medianBefore: +median(timings.before).toFixed(4), medianAfter: +median(timings.after).toFixed(4),
      reductionPercent: reduction(median(timings.before), median(timings.after)),
    },
  }
  writeFileSync(join(dir, 'validation.json'), JSON.stringify(report, null, 2) + '\n')
  console.table(rows)
  console.log(report.error.meanBefore, report.error.meanAfter, report.error.reductionPercent, report.time)
}

try {
  await compare()
} finally {
  await browser.close()
}
