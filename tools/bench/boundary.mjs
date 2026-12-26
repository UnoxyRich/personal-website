// Factorial image test of two independent edits. The ablations live solely in the
// development tab. Normal pages have no benchmark flags or alternate shaders.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { gardenURL } from '../garden-url.mjs'

const [url, dir, mode] = process.argv.slice(2)
if (!url || !dir || ![undefined, '--capture-only', '--score-only'].includes(mode))
  throw new Error('Provide a Vite URL and the run directory from reference.py boundary')
const read = (name) => readFileSync(join(dir, name))
const save = (name, data) => writeFileSync(join(dir, name), data)
const report = (name, data) => save(name, JSON.stringify(data, null, 2) + '\n')
const { poses, distances, seeds, seed: originalSeed, ...reference } = JSON.parse(read('poses.json'))
const { width, height } = reference
assert.equal(distances.length, 13)
assert.deepEqual(seeds, [17, 73])
const views = distances.map((d) => {
  const [xCm, yCm, zCm] = [2, 1, -2].map((k) => Number(((d * k) / 3).toFixed(5)))
  return { xCm, yCm, zCm }
})
const arms = {
  original: { fade: false, skipGlow: false },
  fadeOnly: { fade: true, skipGlow: false },
  skipGlowOnly: { fade: false, skipGlow: true },
  both: { fade: true, skipGlow: true },
}
function frame(name, i) {
  return name + '-' + String(i).padStart(3, '0') + '.png'
}
const picture = (file) => {
  const image = PNG.sync.read(read(file))
  assert.equal(image.width, width)
  assert.equal(image.height, height)
  return image.data
}

async function capture() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto(await gardenURL(page, url), { waitUntil: 'networkidle' })
    await page.waitForFunction(() => window.ready && window.stage?.learned, null, { timeout: 60000 })
    const settings = await page.evaluate((offsets) => {
      debug.hold = true
      stage.use(2)
      stage.resize(innerWidth, innerHeight, 1)
      stage.still = 1
      stage.time = 0
      const gl = stage.renderer.getContext()
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      // Replace only the two lines of buried() changed by the distance fade.
      const shaders = new Map()
      stage.scene.traverse((obj) => {
        const m = obj.material
        if (m?.fragmentShader?.includes('float buried(')) shaders.set(m, m.fragmentShader)
      })
      if (!shaders.size) throw new Error('No projection materials found')
      const draw = stage.film.develop.bind(stage.film)
      window.variant = ({ fade, skipGlow }) => {
        for (const [m, current] of shaders) {
          const baseline = current
            .replace('if (uStray >= .23) return 0.;', 'if (uStray >= 1.) return 0.;')
            .replace(
              'float wind = (1. - uStray) * (1. - smoothstep(.01, .23, uStray));',
              'float wind = 1. - uStray;',
            )
          if (
            !baseline.includes('float wind = 1. - uStray;') ||
            !baseline.includes('if (uStray >= 1.) return 0.;')
          )
            throw new Error('Check shader version')
          const source = fade ? current : baseline
          if (m.fragmentShader !== source) {
            m.fragmentShader = source
            m.needsUpdate = true
          }
        }
        stage.film.develop = (...args) => {
          const spill = stage.film.finish.uniforms.uSpill
          if (spill.value !== 0) throw new Error('Expected a neutral comparison pose')
          if (!skipGlow) spill.value = 0.33
          return draw(...args)
        }
      }
      window.sample = (i) => {
        const { xCm, yCm, zCm } = offsets[i]
        const pose = look(7.5, {
          x: 0,
          y: 0,
          width: innerWidth,
          height: innerHeight,
          ratio: 1,
          spin: 0,
          still: true,
          line: 0,
          loose: 0,
        })
        for (const key of ['eye', 'aim']) {
          const v = pose.lens[key]
          v.set(v.x + xCm / 100, v.y + yCm / 100, v.z + zCm / 100)
        }
        stage.draw({ ...pose, split: -1, vignette: 0, scrim: [0, 0, 0, 0] }, 0)
        if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error('Invalid WebGL capture')
        return stage.canvas.toDataURL('image/png').split(',')[1]
      }
      return {
        gpu,
        triangles: stage.drawn,
        textureWidth: stage.shared.uRoom.value.image.width,
        quality: stage.level,
      }
    }, views)
    for (const [name, switches] of Object.entries(arms)) {
      await page.evaluate((args) => variant(args), switches)
      for (const i of views.keys()) {
        const encoded = await page.evaluate((index) => sample(index), i)
        save(frame(name, i), Buffer.from(encoded, 'base64'))
      }
      // Make sure rendering is independent of the previous camera position.
      const repeat = await page.evaluate(() => sample(0))
      assert.ok(Buffer.from(repeat, 'base64').equals(read(frame(name, 0))), name + ' did not repeat')
      assert.deepEqual(errors, [])
      console.log('Captured', name, views.length)
    }
    report('capture.json', { chrome: browser.version(), ...settings })
  } finally {
    await browser.close()
  }
}
function meanAbsolute(a, b) {
  assert.equal(a.length, b.length)
  let total = 0
  for (let j = 0; j < a.length; j += 4) for (let k = j; k < j + 3; k++) total += Math.abs(a[k] - b[k])
  return total / ((a.length / 4) * 3)
}
// Look for local regressions even where the mean improved. Pick the two
// extremes with the first seed only. Score the same locations with both.
function localErrors(index, targets, original, revised) {
  const size = 80
  const stride = width + 1
  const sums = new Int32Array(stride * (height + 1))
  const error = (a, b, i) =>
    Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
  let low, high
  for (let y = 1; y <= height; y++) {
    let row = 0
    for (let x = 1; x <= width; x++) {
      const i = 4 * ((y - 1) * width + x - 1)
      const at = y * stride + x
      row += error(original, targets[0], i) - error(revised, targets[0], i)
      sums[at] = sums[at - stride] + row
      if (x < size || y < size) continue
      const delta = sums[at] - sums[at - size] - sums[at - size * stride] + sums[at - size * stride - size]
      if (!low || delta < low.delta) low = { x: x - size, y: y - size, delta }
      if (!high || delta > high.delta) high = { x: x - size, y: y - size, delta }
    }
  }
  const boxes = [high, low].map(({ x, y }, k) => {
    const sample = (frame) => {
      const crop = new PNG({ width: size, height: size })
      PNG.bitblt({ data: frame, width, height }, crop, x, y, size, size, 0, 0)
      return crop
    }
    const [before, after, ...refs] = [original, revised, ...targets].map(sample)
    const preview = new PNG({ width: size * 3, height: size })
    ;[refs[0], before, after].forEach((patch, i) => PNG.bitblt(patch, preview, 0, 0, size, size, i * size, 0))
    const file = k ? 'fade-loss.png' : 'fade-gain.png'
    save(file, PNG.sync.write(preview))
    const score = (sample) => refs.map((r) => Number(meanAbsolute(sample.data, r.data).toFixed(6)))
    return { file, x, y, skipGlowOnly: score(before), both: score(after) }
  })
  return { signedCm: distances[index], size, selectedWith: seeds[0], boxes }
}

function score() {
  let regions
  assert.equal(poses.length, views.length * seeds.length)
  const values = Object.keys(arms)
  const byArm = (fn) => Object.fromEntries(values.map((key) => [key, fn(key)]))
  const round = (n) => Number(n.toFixed(6))
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length
  const rows = distances.map((distance, i) => {
    const targets = seeds.map((seed, j) => {
      const row = poses[i + j * views.length]
      const { key, ...settings } = row
      assert.deepEqual(settings, { ...views[i], seed })
      return picture('cycles-' + key + '.png')
    })
    const frames = byArm((k) => picture(frame(k, i)))
    if (Math.abs(distance) <= 0.3) {
      assert.equal(meanAbsolute(frames.original, frames.fadeOnly), 0)
      assert.equal(meanAbsolute(frames.skipGlowOnly, frames.both), 0)
    }
    if (distance === 8.1) regions = localErrors(i, targets, frames.skipGlowOnly, frames.both)
    const errors = byArm((k) => targets.map((target) => round(meanAbsolute(frames[k], target))))
    return { signedCm: distance, ...views[i], referenceDifference: round(meanAbsolute(...targets)), errors }
  })
  const average = byArm((k) => round(mean(rows.flatMap((r) => r.errors[k]))))
  const browser = JSON.parse(read('capture.json'))
  const data = {
    reference: { ...reference, seeds },
    browser,
    description:
      'Diagnostic camera offsets in cm on (2,1,-2)/3 in WebGL right/up/back coordinates. Each arm reports mean absolute RGB error on the 0 to 255 scale against each Cycles seed in the given order. Frozen geometry and wind. Equal weight per view and seed. No timing or perception measurements.',
    arms,
    average,
    rows,
    regions,
  }
  report('boundary.json', data)
  console.log({ average })
}
if (mode !== '--score-only') await capture()
if (mode !== '--capture-only') score()
