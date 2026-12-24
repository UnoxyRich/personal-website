// Local integration checks against the production build. Uses installed Chrome.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'
import { readdirSync, readFileSync } from 'node:fs'
import { once } from 'node:events'

const host = '127.0.0.1'
const server = await preview({ preview: { host, port: 4191, open: false } })
const url = 'http://' + host + ':' + server.httpServer.address().port + '/'
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const issues = []
async function open(options = {}, fallback = false) {
  const page = await browser.newPage(options)
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
  })
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  if (fallback)
    await page.addInitScript(() => {
      window.WebGL2RenderingContext = undefined
    })
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  if (!fallback) {
    await page.waitForSelector('body.ready')
    await page.waitForSelector('canvas')
  }
  return page
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function atStop(page, p) {
  await page.waitForFunction(
    (position) =>
      Math.abs(scrollY / (document.documentElement.scrollHeight - innerHeight) - position) < 0.0007,
    p,
  )
}
const go = async (page, fraction) => {
  await page.evaluate((t) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * t), fraction)
  await wait(950)
}
async function sample(page) {
  const image = PNG.sync.read(await page.screenshot({ scale: 'css' }))
  let saturation = 0,
    bright = 0,
    count = 0
  for (let j = 0; j < image.data.length; j += 4 * 11) {
    const [r, g, b] = image.data.subarray(j, j + 3)
    saturation += Math.max(r, g, b) - Math.min(r, g, b)
    bright += Math.max(r, g, b) > 105 ? 1 : 0
    count++
  }
  assert.ok(bright / count > 0.006, 'The rendered view must have visible highlights')
  return saturation / count
}
async function copy(page, i) {
  await page.waitForFunction(
    (i) => Number(getComputedStyle(document.querySelectorAll('.passage')[i]).opacity) > 0.99,
    i,
  )
  const bounds = await page.locator('.passage').nth(i).boundingBox()
  const { width, height } = page.viewportSize()
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 0.5, 'Clip in chapter ' + i)
  assert.ok(
    bounds.y >= height * 0.08 && bounds.y + bounds.height < height * 0.925,
    'Vertical overlap in chapter ' + i,
  )
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
}

// With ambient motion disabled, returning to the same scroll position
// should reproduce the entire rendered form, down to individual pixels.
async function still(page, fraction) {
  await page.evaluate(async (p) => {
    scrollTo(0, Math.round(p * (document.documentElement.scrollHeight - innerHeight)))
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  }, fraction)
  const frame = await page.screenshot({ clip: { x: 242, y: 65, width: 634, height: 445 } })
  return PNG.sync.read(frame).data
}

async function testRecovery(page) {
  const supported = await page.evaluate(() => {
    const extension = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    if (!extension) return false
    window.restoreScene = () => extension.restoreContext()
    extension.loseContext()
    return true
  })
  if (!supported) return console.log('Context recovery skipped, extension unavailable')
  await page.waitForSelector('body:not(.playing)')
  assert.equal(await page.locator('section:visible').count(), 5)
  await page.evaluate(() => window.restoreScene())
  await page.waitForSelector('body.ready')
  await copy(page, 3)
  assert.ok((await sample(page)) > 10, 'Recovered scene must render in color')
  console.log('Restored the active chapter after a lost WebGL context')
}

try {
  const files = readdirSync('dist', { recursive: true }).filter((f) => typeof f === 'string')
  assert.equal(files.filter((f) => f.endsWith('.kyo')).length, 4)
  assert.equal(
    files.filter((f) => /\.(?:png|jpe?g|webp|avif|gif|mp4|webm|mov|blend|zip|tar|gz)$/i.test(f)).length,
    0,
  )
  const html = readFileSync('dist/index.html', 'utf8')
  assert.doesNotMatch(
    html,
    /<(?:img|video|picture)|mailto:|personal website|portfolio|testimonials?|clients?/i,
  )
  const page = await open({ viewport: { width: 1366, height: 800 } })
  await copy(page, 0)
  assert.ok((await sample(page)) < 10, 'Opening must be graphite')
  await page.locator('#display').click()
  await wait(810)
  assert.ok((await sample(page)) > 12, 'Render control must reveal color')
  await page.mouse.wheel(0, 6)
  await wait(270)
  assert.ok((await sample(page)) > 12, 'A small scroll must not snap back to graphite')
  await page.locator('#display').click()
  await wait(810)
  assert.ok((await sample(page)) < 10)
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight / innerHeight < 3.6))
  for (const amount of [18, 58, 101, 77, 39, 18, 7, 3, 1]) {
    await page.mouse.wheel(0, amount)
    await wait(18)
  }
  await atStop(page, 0.145)
  await copy(page, 1)
  await page.mouse.wheel(0, 55)
  await atStop(page, 0.388)
  await copy(page, 2)
  await page.mouse.wheel(0, -72)
  await atStop(page, 0.145)
  await copy(page, 1)
  await page.keyboard.press('PageDown')
  await atStop(page, 0.388)
  await wait(150)
  await page.mouse.move(550, 550)
  await page.mouse.down()
  await page.mouse.move(550, 358, { steps: 6 })
  const held = await page.evaluate(() => scrollY)
  await wait(230)
  assert.equal(await page.evaluate(() => scrollY), held)
  await page.mouse.up()
  await atStop(page, 0.641)
  await page.mouse.wheel(0, 45)
  await wait(440)
  await page.mouse.wheel(0, -45)
  await atStop(page, 0.641)
  await copy(page, 3)
  for (const [p, i] of [
    [0.388, 2],
    [0.641, 3],
    [0.919, 4],
  ]) {
    await go(page, p)
    await copy(page, i)
    assert.ok((await sample(page)) > 9, 'Full color at ' + p)
  }
  for (const p of [0.778, 0.51, 0.27]) {
    await go(page, p)
    assert.ok((await sample(page)) < 10, 'Full-scene wireframe during morph ' + p)
    assert.equal(
      await page.evaluate(() =>
        [...document.querySelectorAll('.passage')].every((el) => el.style.opacity === '0'),
      ),
      true,
    )
  }
  await page.locator('#index-open').click()
  assert.equal(await page.locator('dialog').isVisible(), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog').isVisible(), false)
  await page.locator('#index-open').click()
  await page.locator('.index-list a').nth(2).click()
  await copy(page, 3)
  await page.keyboard.press('End')
  await page.getByRole('button', { name: 'Back to start' }).waitFor()
  await page.locator('#advance').click()
  await copy(page, 0)
  await page.locator('.marker a').nth(1).click()
  await copy(page, 2)
  await page.locator('.brand').click()
  await copy(page, 0)
  await page.close()
  console.log('Desktop passed: pixels, wheel, reverse scroll, keyboard, menu, chapters and render switch')

  const frozen = await open({ viewport: { width: 940, height: 575 }, reducedMotion: 'reduce' })
  for (const p of [0.268, 0.519, 0.778]) {
    const before = await still(frozen, p)
    assert.ok(before.equals(await still(frozen, p)), 'The paused shape moved at ' + p)
    assert.ok(!before.equals(await still(frozen, p + 0.016)), 'The shape did not change at ' + p)
    assert.ok(before.equals(await still(frozen, p)), 'Reversing the scroll changed the shape at ' + p)
  }
  await still(frozen, 0.641)
  await testRecovery(frozen)
  await frozen.close()
  console.log('Reversibility passed: pause, scrub and exact pixel comparison for all three morphs')

  const phone = await open({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  })
  await copy(phone, 0)
  const client = await phone.context().newCDPSession(phone)
  const finger = async (type, y) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 214, y }] : [] })
  await finger('touchStart', 712)
  for (let step = 0; step < 6; step++) {
    await finger('touchMove', 705 - step * 9)
    await wait(24)
  }
  await wait(190)
  await finger('touchEnd')
  await atStop(phone, 0.145)
  assert.ok((await phone.evaluate(() => scrollY)) > 240)
  await phone.locator('#index-open').tap()
  await phone.locator('#motion').tap()
  await phone.locator('.index-list a').nth(3).tap()
  await copy(phone, 4)
  assert.equal(await phone.evaluate(() => document.documentElement.dataset.motion), 'reduced')
  await phone.setViewportSize({ width: 844, height: 390 })
  await wait(240)
  await copy(phone, 4)
  await phone.setViewportSize({ width: 390, height: 844 })
  await wait(240)
  await copy(phone, 4)
  await phone.locator('#display').tap()
  await wait(100)
  assert.ok((await sample(phone)) < 10)
  await phone.locator('#advance').tap()
  await phone.getByRole('button', { name: 'Back to start' }).waitFor()
  await phone.locator('#advance').tap()
  await copy(phone, 0)
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [412, 915],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1920, 1080],
  ]) {
    await phone.setViewportSize({ width, height })
    for (const [p, i] of [
      [0, 0],
      [0.146, 1],
      [0.388, 2],
      [0.641, 3],
      [0.919, 4],
    ]) {
      await phone.evaluate((t) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * t), p)
      await copy(phone, i)
    }
  }
  await phone.close()
  console.log('Mobile passed: touch, chapter navigation, motion control and seven viewport sizes')

  const fallback = await open({ viewport: { width: 390, height: 844 } }, true)
  assert.equal(await fallback.locator('canvas').count(), 0)
  assert.equal(await fallback.locator('section:visible').count(), 5)
  assert.equal(await fallback.locator('#index-open').isVisible(), false)
  await fallback.close()
  assert.deepEqual(issues, [])
  console.log('Build and text fallback passed, no browser or network errors')
} finally {
  await browser.close()
  server.httpServer.close()
  if (server.httpServer.listening) await once(server.httpServer, 'close')
}
