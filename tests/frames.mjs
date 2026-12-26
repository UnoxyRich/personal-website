// Sample browser presentation intervals on the real, unmodified route.
// This is a local measurement, not a fixed frame-rate assertion for CI.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { caption } from '../src/scene/arc.ts'

const server = await preview({ preview: { host: '127.0.0.1', port: 4192, open: false } })
const root = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
const viewport = { width: 1440, height: 900 }
const deviceScaleFactor = 2
const results = { viewport, deviceScaleFactor, runs: [] }
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }),
    headless: true,
  })
  results.browser = browser.version()
  for (const low of [false, true]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor, reducedMotion: 'no-preference' })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('response', (response) => {
      if (!response.ok() && response.status() !== 304) errors.push(response.url())
    })
    await page.goto(root)
    await page.waitForSelector('body.ready')
    await page.locator('#index-open').click()
    const toggle = page.locator('#budget')
    if ((await toggle.getAttribute('aria-pressed')) !== String(low)) await toggle.click()
    await page.locator('#index-close').click()
    const report = await page.evaluate(async (caption) => {
      const frame = () => new Promise(requestAnimationFrame)
      const stage = document.querySelector('#stage canvas')
      const low = document.querySelector('#power').getAttribute('aria-pressed') === 'true'
      const gl = stage.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'undisclosed'
      const data = []
      let samples = []
      // A timely animation callback alone does not prove the geometry
      // was ready. Count the moving solid batch, which uses one indexed
      // triangle per instance. Exclude zero-instance preloads and leaves.
      const draw = gl.drawElementsInstanced.bind(gl)
      let surfaces = 0,
        expected = 0
      gl.drawElementsInstanced = (mode, count, type, offset, instances) => {
        if (mode === gl.TRIANGLES && count === 3 && instances > 0) surfaces++
        draw(mode, count, type, offset, instances)
      }
      function record(segment) {
        const sorted = samples.slice().sort((a, b) => a - b)
        const ms = samples.reduce((a, b) => a + b, 0)
        const round = (n) => Math.round(n * 100) / 100
        const percentile = (q) => round(sorted[Math.ceil(sorted.length * q) - 1])
        data.push({
          segment,
          width: stage.width,
          height: stage.height,
          frames: samples.length,
          surfaceDraws: surfaces,
          expectedDraws: expected,
          fps: round((1000 * samples.length) / ms),
          medianMs: percentile(0.5),
          p95Ms: percentile(0.95),
          maxMs: percentile(1),
          over33ms: sorted.filter((n) => n > 33).length,
        })
        samples = []
        surfaces = expected = 0
      }
      let t = await frame()
      async function sample() {
        const next = await frame()
        samples.push(next - t)
        t = next
      }
      const turns = Number(getComputedStyle(document.body).getPropertyValue('--length'))
      const range = (document.documentElement.scrollHeight - innerHeight) / turns
      // Sample the actual scroll path. The harness supplies equal distances
      // once per presented frame, including the return to the opening.
      for (let i = 0; i < turns; i++) {
        for (let j = 0; j < 60; j++) await sample()
        record(String(i))
        for (let j = 1; j <= 90; j++) {
          if (Math.min(j, 90 - j) / 90 > caption) expected++
          scrollTo({ top: Math.round((i + j / 90) * range), behavior: 'instant' })
          await sample()
        }
        if (document.getElementById('travel-status').textContent) throw Error('Missing geometry at ' + i)
        record(i + ' → ' + ((i + 1) % turns))
      }
      return { low, renderer, data }
    }, caption)
    assert.equal(report.low, low)
    assert.deepEqual(errors, [])
    if (low) assert.ok(report.data.every((r) => r.width * r.height <= 921600))
    console.log(low ? 'Low power' : 'Standard', report.renderer)
    console.table(report.data)
    results.runs.push(report)
    await page.close()
  }
  if (process.env.KOYO_REPORT) writeFileSync(process.env.KOYO_REPORT, JSON.stringify(results, null, 2) + '\n')
} finally {
  await browser?.close()
  server.httpServer.close()
}
