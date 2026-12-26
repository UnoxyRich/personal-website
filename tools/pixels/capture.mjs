// Record training pairs for the upscaler from the live renderer: the same view drawn
// at half resolution, and at full resolution with sixteen samples per pixel.
//
//   npm run dev -- --port 5273
//   node tools/pixels/capture.mjs http://127.0.0.1:5273/ .work/pixels [views]
//
// Training views move the camera away from the seat. Test views sit exactly in it,
// so the page never shows the network a picture it was trained on.
import { chromium } from 'playwright-core'
import { gardenURL } from '../garden-url.mjs'
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs'

const [url, out, count = '720'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const SIZE = 384
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
page.on('pageerror', (e) => console.log('page error', e.message))
await page.goto(await gardenURL(page, url))
await page.waitForFunction(() => window.ready, null, { timeout: 90000 })
await page.evaluate((size) => {
  const { stage, look, debug } = window
  debug.hold = true
  stage.resize(size, size, 1)
  // Half floats to numbers, once for all 65,536 of them.
  const table = new Float32Array(65536)
  for (let h = 0; h < 65536; h++) {
    const e = (h >> 10) & 31, f = h & 1023, s = h & 32768 ? -1 : 1
    table[h] = e ? s * 2 ** (e - 15) * (1 + f / 1024) : s * 2 ** -14 * (f / 1024)
  }
  const F = 1.1048688888549805, A = 4272 / 2880, RISE = 0.5312983
  const film = stage.film
  stage.renderer.setPixelRatio(1)
  const read = (target, n, into, scale) => {
    const raw = new Uint16Array(n * n * 4)
    stage.renderer.readRenderTargetPixels(target, 0, 0, n, n, raw)
    for (let i = 0, o = 0; i < raw.length; i += 4) for (let k = 0; k < 3; k++, o++) into[o] += table[raw[i + k]] * scale
  }
  const pack = (values) => {
    const q = new Uint16Array(values.length)
    for (let i = 0; i < q.length; i++) q[i] = Math.min(65535, Math.max(0, Math.round(values[i] * 32768)))
    const bytes = new Uint8Array(q.buffer)
    let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }
  window.pair = ({ eye, u, v, plate, time, rise, samples }) => {
    // Dense screens use two samples per pixel, others four. The network sees both.
    if (film.small.samples !== samples) {
      film.small.dispose()
      film.small.samples = samples
    }
    const base = look(7.5, { x: 0, y: 0, spin: 0, width: size, height: size, ratio: 1, line: 0, loose: 0, still: true })
    const focal = (plate * F * 2) / size
    const home = [-focal * ((u - 0.5) / F), -focal * ((v - RISE) / (F * A))]
    const [x, y, z] = eye
    const V = stage.watcher.constructor
    const draw = (quarter, dx, dy) => {
      stage.time = time
      stage.draw({ ...base, rise, split: -1, quarter, lens: { eye: new V(x, y, z), aim: new V(x, y, z - 9), focal, shift: [home[0] + (2 * dx) / size, home[1] + (2 * dy) / size] } }, 0)
    }
    const full = new Float32Array(size * size * 3), small = new Float32Array((size / 2) ** 2 * 3)
    for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
      draw(false, dx, dy)
      read(film.frame, size, full, 0.25)
    }
    draw(true, 0, 0)
    read(film.small, size / 2, small, 1)
    return [pack(full), pack(small)]
  }
}, SIZE)

let seed = 20261226
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const seat = [-0.798, -0.288, 4.78]
const between = (a, b) => a + (b - a) * random()
const views = { train: [], test: [] }
while (views.train.length < +count) {
  const eye = [seat[0] + between(-0.4, 0.4), seat[1] + between(-0.16, 0.3), seat[2] + between(-0.9, 0.3)]
  if (Math.hypot(...eye.map((v, k) => v - seat[k])) < 0.06) continue
  views.train.push({ eye, u: between(0.05, 0.95), v: between(0.06, 0.94), plate: 1100 * (3400 / 1100) ** random(), time: between(0, 90), rise: random() < 0.3 ? 1 : 0, samples: random() < 0.6 ? 2 : 4 })
}
for (const plate of [1440, 2880]) {
  const step = SIZE / plate
  for (let u = step / 2; u < 1; u += step * (plate > 2000 ? 1.4 : 1))
    for (let v = (step / 2) * 1.4833; v < 1; v += step * 1.4833 * (plate > 2000 ? 1.4 : 1)) views.test.push({ eye: seat, u, v, plate, time: 40 + 7 * random(), rise: 0, samples: plate > 2000 ? 2 : 4 })
}
const begin = Date.now()
for (const [name, list] of Object.entries(views)) {
  const full = createWriteStream(`${out}/${name}.full.u16`), small = createWriteStream(`${out}/${name}.small.u16`)
  for (const view of list) {
    const [a, b] = await page.evaluate((v) => window.pair(v), view)
    full.write(Buffer.from(a, 'base64'))
    small.write(Buffer.from(b, 'base64'))
  }
  await Promise.all([full, small].map((s) => new Promise((done) => s.end(done))))
  writeFileSync(`${out}/${name}.json`, JSON.stringify({ size: SIZE, count: list.length, scale: 32768, views: list }))
  console.log(name, list.length, 'views', Math.round((Date.now() - begin) / 1000), 's')
}
await browser.close()
