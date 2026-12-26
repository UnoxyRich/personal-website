// Checks the production build in a real browser. Run with: npm run test:browser
// BROWSER=webkit or BROWSER=firefox uses that engine from Playwright.
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'

const engine = process.env.BROWSER ?? 'chrome'
const server = process.env.SITE ? null : await preview({ preview: { port: 5290, strictPort: true }, logLevel: 'error' })
const url = process.env.SITE ?? 'http://localhost:5290/'
const browser =
  engine === 'webkit' ? await webkit.launch() : engine === 'firefox' ? await firefox.launch() : await chromium.launch({
    executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
const results = []
async function check(name, run, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  try {
    await run(page, problems)
    results.push([true, name])
  } catch (error) {
    results.push([false, `${name}\n    ${String(error.message).split('\n').slice(0, 4).join('\n    ')}`])
  }
  await context.close()
}
const open = async (page, hash = '') => {
  await page.goto(url + hash)
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 })
}
const shot = async (page, clip) => PNG.sync.read(await page.screenshot({ clip }))
const gap = (a, b) => {
  let sum = 0
  for (let i = 0; i < a.data.length; i += 4) for (let k = 0; k < 3; k++) sum += Math.abs(a.data[i + k] - b.data[i + k])
  return sum / ((a.data.length / 4) * 3)
}
const offscreen = (page) =>
  page.evaluate(() => {
    const bad = []
    for (const node of document.querySelectorAll('.on > .words > *')) {
      const r = node.getBoundingClientRect()
      const flows = getComputedStyle(node.parentElement).position === 'relative'
      if (r.left < 0 || r.right > innerWidth + 1 || (!flows && (r.top < 40 || r.bottom > innerHeight + 1))) bad.push(node.textContent.trim().slice(0, 40) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round))
    }
    const meter = document.getElementById('meter')
    if (meter.classList.contains('on')) {
      const m = meter.getBoundingClientRect()
      for (const node of document.querySelectorAll('.on > .words > *')) {
        const r = document.createRange()
        r.selectNodeContents(node)
        for (const box of r.getClientRects()) if (box.left < m.right && box.right > m.left && box.top < m.bottom && box.bottom > m.top) bad.push('counter over: ' + node.textContent.trim().slice(0, 30))
      }
    }
    if (document.documentElement.scrollWidth > innerWidth) {
      const wide = [...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > innerWidth + 1).slice(-3)
      bad.push(`page is ${document.documentElement.scrollWidth - innerWidth} wider than the screen: ` + wide.map((n) => n.tagName + '.' + n.className + '#' + n.id).join(', '))
    }
    return bad
  })
const ids = ['top', 'waste', 'hidden', 'shape', 'tests', 'light', 'pixels', 'proof', 'labs', 'play']

for (const [name, width, height] of [['laptop', 1440, 900], ['short laptop', 1280, 640], ['desktop', 1920, 1080], ['tablet', 820, 1180], ['phone', 390, 844], ['small phone', 360, 640]])
  await check(`every chapter fits a ${name}`, async (page, problems) => {
    await open(page)
    for (const [i, id] of ids.entries()) {
      await page.evaluate(([i, reads]) => {
        const tops = [...document.querySelectorAll('.chapter')].map((s) => s.offsetTop), end = document.documentElement.scrollHeight - innerHeight
        scrollTo({ top: tops[i] + ((tops[i + 1] ?? end) - tops[i]) * reads[i], behavior: 'instant' })
      }, [i, [0, 0.42, 0.42, 0.42, 0.7, 0.6, 0.6, 0.45, 0.45, 0.85]])
      await page.waitForFunction((id) => document.getElementById(id).classList.contains('on'), id, { timeout: 9000 })
      await page.waitForTimeout(900)
      const bad = await offscreen(page)
      assert.equal(bad.length, 0, `${id}: ${bad.join(' | ')}`)
    }
    assert.deepEqual(problems, [])
  }, { viewport: { width, height } })

await check('the reflection moves with the camera', async (page) => {
  await open(page)
  const water = { x: 340, y: 560, width: 760, height: 90 }
  await page.mouse.move(20, 300)
  await page.waitForTimeout(2600)
  const left = await shot(page, water)
  await page.mouse.move(1420, 300, { steps: 5 })
  await page.waitForTimeout(2600)
  assert.ok(gap(left, await shot(page, water)) > 6)
})

await check('the comparison line can be dragged and moved with keys', async (page) => {
  await open(page, '#proof')
  const line = page.getByRole('slider')
  await line.waitFor()
  await page.waitForTimeout(800)
  await page.mouse.move(720, 480)
  await page.mouse.down()
  await page.mouse.move(300, 480, { steps: 8 })
  await page.mouse.up()
  assert.equal(await line.getAttribute('aria-valuenow'), '21')
  await line.focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await line.getAttribute('aria-valuenow'), '23')
  await page.waitForTimeout(900)
  const box = await line.boundingBox()
  assert.ok(Math.abs(box.x + box.width / 2 - 1440 * 0.23) < 12)
})

await check('the page ends on our goal, with its text and contact in view', async (page) => {
  await open(page)
  await page.evaluate(() => scrollTo({ top: 1e9, behavior: 'instant' }))
  await page.waitForFunction(() => document.getElementById('play').classList.contains('on'), null, { timeout: 9000 })
  for (const name of ['contact@unoxyrich.ccwu.cc', 'Open source we use']) assert.ok(await page.getByRole('link', { name }).isVisible(), name)
  const lead = await page.evaluate(() => [...document.querySelectorAll('.lead')].map((n) => n.offsetWidth))
  assert.ok(lead.every((w) => w > 400), `lead text is ${lead} wide`)
})

await check('header links open their chapter and focus follows', async (page) => {
  await open(page)
  await page.getByRole('link', { name: 'For AI labs' }).first().click()
  await page.waitForFunction(() => document.getElementById('labs').classList.contains('on'))
  await page.getByRole('link', { name: 'Work with us' }).first().waitFor()
  assert.match(page.url(), /#labs$/)
  await page.goBack()
  await page.waitForFunction(() => document.getElementById('top').classList.contains('on'))
})

await check('less motion shows still pictures', async (page) => {
  await open(page)
  await page.waitForTimeout(900)
  const clip = { x: 330, y: 110, width: 780, height: 420 }
  const a = await shot(page, clip)
  await page.mouse.move(200, 200)
  await page.waitForTimeout(900)
  // Film grain is off when nothing moves, so the two pictures are identical.
  assert.ok(gap(a, await shot(page, clip)) < 0.05)
  await page.evaluate(() => document.getElementById('labs').scrollIntoView({ behavior: 'instant' }))
  await page.waitForFunction(() => document.getElementById('labs').classList.contains('on'))
}, { reducedMotion: 'reduce' })

const readable = async (page) => {
  const seen = await page.evaluate(() => [...document.querySelectorAll('h1, .words h2, .words p:not(.aside)')].every((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && n.getBoundingClientRect().height > 10))
  assert.ok(seen, 'text is hidden')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
}
await check('without 3D support the page is still readable', async (page) => {
  await page.addInitScript(() => delete window.WebGL2RenderingContext)
  await page.goto(url)
  await readable(page)
})
await check('a failed download leaves a readable page', async (page) => {
  await page.route('**/set.bin', (route) => route.fulfill({ status: 500 }))
  await page.goto(url)
  await page.waitForFunction(() => !document.documentElement.classList.contains('live'), null, { timeout: 20000 })
  await readable(page)
})
await check('without scripts the page is still readable', async (page) => {
  await page.goto(url)
  await page.getByRole('heading', { name: /98 of every 100/ }).waitFor()
}, { javaScriptEnabled: false })

for (const width of [1440, 390])
  await check(`the methods page works at ${width}`, async (page, problems) => {
    await page.goto(url + 'method.html')
    await page.waitForLoadState('networkidle')
    assert.deepEqual(await page.evaluate(() => [...document.images].filter((i) => !i.complete || !i.naturalWidth).map((i) => i.src)), [])
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    for (const link of await page.evaluate(() => [...document.querySelectorAll('a[href^="./"]')].map((a) => a.href.split('#')[0]))) assert.ok((await page.request.get(link)).ok(), link)
    assert.deepEqual(problems, [])
  }, { viewport: { width, height: 844 } })

for (const [ok, name] of results) console.log(ok ? '✔' : '✖', name)
await browser.close()
await server?.close()
process.exit(results.every(([ok]) => ok) ? 0 : 1)
