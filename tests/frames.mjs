// Sample browser presentation intervals on the real, unmodified route.
// This is a local measurement, not a fixed frame-rate assertion for CI.
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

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
    const report = await page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame)
      const stage = document.querySelector('#stage canvas')
      const low = document.querySelector('#power').getAttribute('aria-pressed') === 'true'
      const gl = stage.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'undisclosed'
      const data = []
      let samples = []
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
          fps: round((1000 * samples.length) / ms),
          medianMs: percentile(0.5),
          p95Ms: percentile(0.95),
          maxMs: percentile(1),
          over33ms: sorted.filter((n) => n > 33).length,
        })
        samples = []
      }
      let t = await frame()
      async function sample() {
        const next = await frame()
        samples.push(next - t)
        t = next
      }
      const turns = Number(getComputedStyle(document.body).getPropertyValue('--length'))
      const current = () => (turns * scrollY) / (document.documentElement.scrollHeight - innerHeight)
      const controls = document.getElementById('advance')
      for (let i = 0; i <= turns; i++) {
        if (i) {
          controls.click()
          const start = t
          while (Math.abs(current() - i) > 0.002 || document.getElementById('travel-status').textContent) {
            if (t - start > 12000) throw Error('Camera did not reach stop ' + i)
            await sample()
          }
          record(i - 1 + ' → ' + i)
        }
        for (let j = 0; j < 60; j++) await sample()
        record(String(i))
      }
      controls.click()
      const start = t
      while (current() > 0.002 || document.getElementById('travel-status').textContent) {
        if (t - start > 12000) throw Error('Camera did not complete replay')
        await sample()
      }
      record(turns + ' → 0')
      return { low, renderer, data }
    })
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
