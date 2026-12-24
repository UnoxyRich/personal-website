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
  page.on('request', (r) => {
    if (!r.url().startsWith(url)) issues.push('Off-site request ' + r.url())
  })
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
    await page.waitForSelector('#stage canvas')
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
  const footer = await page.locator('footer').boundingBox()
  const header = await page.locator('header').boundingBox()
  assert.ok(
    bounds.y + bounds.height <= footer.y + 1 && bounds.y >= header.y + header.height - 1,
    'Header/footer overlap in chapter ' + i + ' at ' + width + '×' + height,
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
    const extension = document
      .querySelector('#stage canvas')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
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
  assert.ok((await sample(page)) > 5, 'Recovered scene must render in color')
  console.log('Restored the active chapter after a lost WebGL context')
}

const stops = [0, 0.22, 0.46, 0.71, 1]
async function chapter(page, i) {
  await atStop(page, stops[i])
  await copy(page, i)
  await wait(125)
}

const pixels = async (page, clip) => PNG.sync.read(await page.screenshot({ clip, scale: 'css' })).data
function change(a, b, threshold = 12) {
  let difference = 0
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > threshold) difference++
  return difference / (a.length / 4)
}

async function checkAudit(page) {
  const report = JSON.parse(readFileSync('dist/koyo/measurements.json', 'utf8'))
  await page.locator('#precision button').click()
  await page.waitForSelector('#overlap canvas')
  const offset = await page.evaluate(() => scrollY)
  const read = async (selector) => page.locator(selector).textContent()
  assert.equal(await read('#result'), '99.43%')
  assert.equal(await read('#mean'), '99.58%')
  assert.equal(await read('#angle'), '45°')
  await page.locator('#zoom').click()
  await page.locator('#azimuth').focus()
  await page.keyboard.press('ArrowRight')
  await page.locator('[data-pitch="20"]').click()
  await page.waitForFunction(() => document.querySelector('#angle').textContent === '60°')
  await wait(75)
  for (const variant of ['tuned', 'control']) {
    await page.locator('[data-variant="' + variant + '"]').click()
    const stats = (variant === 'tuned' ? report : report.control).silhouette
    const row = stats.measurements.find((m) => m.azimuth === 60 && m.elevation === 20)
    await wait(75)
    assert.equal(await read('#result'), ((100 * row.intersection) / row.union).toFixed(2) + '%')
    assert.equal(
      await read('#sample-count'),
      row.intersection.toLocaleString('en-US') +
        ' shared pixels · ' +
        (row.union - row.intersection) +
        ' differ',
    )
    assert.equal(await read('#mean'), (100 * stats.average).toFixed(2) + '%')
    assert.ok(
      await page.locator('#overlap canvas').evaluate((c) => {
        const ctx = c.getContext('2d')
        const arr = ctx.getImageData(0, 0, c.width, c.height).data
        return arr.some((v, i) => i % 4 === 0 && v === 255) && arr.some((v, i) => i % 4 === 0 && v === 154)
      }),
      'Both overlap and differences should be visible',
    )
  }
  await page.locator('#worst').click()
  await page.waitForFunction(() => document.querySelector('#result').textContent === '99.32%')
  await page.locator('#overlap').click()
  assert.equal(await page.locator('#overlap').getAttribute('aria-pressed'), 'false')
  await page.locator('#audit summary').click()
  await page.locator('details[open] p').last().waitFor()
  const downloaded = page.waitForEvent('download')
  await page.locator('.download').click()
  const download = await downloaded
  assert.deepEqual(readFileSync(await download.path()), readFileSync('dist/koyo/measurements.json'))
  await download.delete()
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => scrollY), offset)
  await copy(page, 3)
  console.log('Checked dynamic overlap, chain magnification, tuned control and data download')
}

try {
  const files = readdirSync('dist', { recursive: true }).filter((f) => typeof f === 'string')
  assert.deepEqual(files.filter((f) => f.endsWith('.kyo')).sort(), [
    'koyo/control.kyo',
    'koyo/courtyard.kyo',
    'koyo/lantern.kyo',
    'koyo/source.kyo',
  ])
  assert.deepEqual(
    files.filter((f) => /\.(?:png|jpe?g|webp|avif|gif|mp4|webm|mov|blend|zip|tar|gz)$/i.test(f)).sort(),
    ['koyo/03-blue-hour.webp', 'koyo/radiance.webp'],
  )
  const html = readFileSync('dist/index.html', 'utf8')
  assert.doesNotMatch(
    html,
    /<(?:img|video|picture)|mailto:|personal website|portfolio|testimonials?|clients?/i,
  )
  const page = await open({ viewport: { width: 1366, height: 800 } })
  await chapter(page, 0)
  const resources = () =>
    page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()))
  assert.ok(!(await resources()).includes('source.kyo') && !(await resources()).includes('control.kyo'))
  assert.ok((await sample(page)) > 20, 'Opening must show Blue Hour in color')
  const top = { x: 490, y: 370, width: 386, height: 100 }
  const water = { ...top, y: 493 }
  const a = await pixels(page, top),
    b = await pixels(page, water)
  await wait(440)
  const landDrift = change(a, await pixels(page, top)),
    waterDrift = change(b, await pixels(page, water))
  assert.ok(
    landDrift < 0.005 && waterDrift > 0.075,
    'Reflected type and water should move independently ' + [landDrift, waterDrift],
  )
  await page.locator('#display').click()
  await wait(810)
  assert.ok((await sample(page)) < 10, 'Render control must reveal wireframe')
  await page.mouse.wheel(0, 6)
  await wait(270)
  assert.ok((await sample(page)) < 10, 'A small scroll must not reset the wireframe')
  await page.locator('#display').click()
  await wait(810)
  assert.ok((await sample(page)) > 20)
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight / innerHeight < 3.6))
  for (const amount of [18, 58, 101, 77, 39, 18, 7, 3, 1]) {
    await page.mouse.wheel(0, amount)
    await wait(18)
  }
  await chapter(page, 1)
  await page.mouse.wheel(0, 55)
  await chapter(page, 2)
  assert.ok((await sample(page)) < 10, 'The topology chapter must be in wireframe')
  const piece = { x: 720, y: 135, width: 410, height: 526 }
  const reduced = await pixels(page, piece)
  await page.locator('#compare').click()
  await page.waitForSelector('#compare[aria-pressed="true"]')
  await wait(135)
  assert.ok(change(reduced, await pixels(page, piece)) > 0.08, 'Source density must differ')
  await page.locator('#compare').click()
  await wait(115)
  assert.ok(change(reduced, await pixels(page, piece)) < 0.02, 'Switching buffers should keep the view')
  await page.keyboard.press('ArrowRight')
  await wait(400)
  assert.ok(change(reduced, await pixels(page, piece)) > 0.1, 'Manual keyboard orbit must rotate the lantern')
  await page.mouse.move(880, 260)
  await page.mouse.down()
  await page.mouse.move(1052, 288, { steps: 7 })
  await page.mouse.up()
  await chapter(page, 2)
  await page.locator('#compare').click()
  await page.mouse.wheel(0, -72)
  await chapter(page, 1)
  assert.equal(await page.locator('#compare').getAttribute('aria-pressed'), 'false')
  await page.keyboard.press('PageDown')
  await chapter(page, 2)
  await page.mouse.move(550, 550)
  await page.mouse.down()
  await page.mouse.move(550, 358, { steps: 6 })
  const held = await page.evaluate(() => scrollY)
  await wait(230)
  assert.equal(await page.evaluate(() => scrollY), held)
  await page.mouse.up()
  await chapter(page, 3)
  await page.mouse.wheel(0, 45)
  await wait(440)
  await page.mouse.wheel(0, -45)
  await chapter(page, 3)
  await checkAudit(page)
  await page.locator('#index-open').click()
  assert.equal(await page.locator('#index').isVisible(), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#index').isVisible(), false)
  await page.locator('#index-open').click()
  await page.locator('.index-list a').nth(1).click()
  await chapter(page, 2)
  await page.keyboard.press('End')
  await chapter(page, 4)
  await page.getByRole('button', { name: 'Back to start' }).click()
  await chapter(page, 0)
  await page.locator('.marker a').nth(1).click()
  await chapter(page, 2)
  await page.locator('.brand').click()
  await chapter(page, 0)
  await page.close()
  console.log('Desktop passed including reflection, gesture pacing, scrub, reverse and mesh comparison')
  const frozen = await open({ viewport: { width: 940, height: 575 }, reducedMotion: 'reduce' })
  await frozen.mouse.click(644, 202)
  await chapter(frozen, 1)
  await still(frozen, 0.83)
  await frozen.reload()
  await frozen.waitForSelector('body.ready')
  await chapter(frozen, 0)
  for (const p of [0, 0.08, 0.33, 0.61, 0.83]) {
    const before = await still(frozen, p)
    assert.ok(before.equals(await still(frozen, p)), 'The paused camera moved at ' + p)
    assert.ok(!before.equals(await still(frozen, p + 0.016)), 'The camera did not change at ' + p)
    assert.ok(before.equals(await still(frozen, p)), 'Reversing the scroll changed the pixels at ' + p)
  }
  await still(frozen, 0.71)
  await testRecovery(frozen)
  await frozen.close()
  console.log('Reversibility passed with exact pixel comparisons for the full path')
  const phone = await open({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  })
  await copy(phone, 0)
  const client = await phone.context().newCDPSession(phone)
  const finger = async (type, y, x = 214) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x, y }] : [] })
  await finger('touchStart', 712)
  for (let step = 0; step < 6; step++) {
    await finger('touchMove', 705 - step * 9)
    await wait(24)
  }
  await wait(190)
  await finger('touchEnd')
  await chapter(phone, 1)
  const piecePhone = { x: 65, y: 50, width: 265, height: 358 }
  const front = await pixels(phone, piecePhone)
  await finger('touchStart', 250, 310)
  for (let step = 0; step < 7; step++) await finger('touchMove', 250 + step * 2, 302 - step * 18)
  await finger('touchEnd')
  await chapter(phone, 1)
  assert.ok(change(front, await pixels(phone, piecePhone)) > 0.09, 'Touch orbit must change the view')
  await phone.locator('#index-open').tap()
  await phone.locator('#motion').tap()
  await phone.locator('.index-list a').nth(3).tap()
  await copy(phone, 4)
  assert.equal(await phone.evaluate(() => document.documentElement.dataset.motion), 'reduced')
  for (const [width, height] of [
    [844, 390],
    [390, 844],
  ]) {
    await phone.setViewportSize({ width, height })
    await wait(240)
    await copy(phone, 4)
  }
  await phone.locator('#display').tap()
  await wait(110)
  assert.ok((await sample(phone)) < 10)
  await phone.locator('#scale button').tap()
  await phone.waitForSelector('#overlap canvas')
  await phone.locator('#zoom').tap()
  await phone.locator('[data-variant="control"]').tap()
  await phone.locator('#worst').tap()
  await phone.waitForFunction(() => document.querySelector('#result').textContent === '99.32%')
  await phone.locator('#audit-close').tap()
  await phone.locator('#advance').tap()
  await copy(phone, 0)
  await phone.touchscreen.tap(317, 308)
  await chapter(phone, 1)
  await phone.locator('.brand').tap()
  await chapter(phone, 0)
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
    await wait(140)
    for (const [i, p] of stops.entries()) {
      await phone.evaluate((t) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * t), p)
      await copy(phone, i)
    }
  }
  await phone.close()
  console.log(
    'Mobile passed with vertical touch, sideways orbit, motion control, rotation and seven additional sizes',
  )
  const fallback = await open({ viewport: { width: 390, height: 844 } }, true)
  assert.equal(await fallback.locator('canvas').count(), 0)
  assert.equal(await fallback.locator('section:visible').count(), 5)
  assert.equal(await fallback.locator('#index-open').isVisible(), false)
  assert.match(
    await fallback.locator('#opening').evaluate((e) => getComputedStyle(e).backgroundImage),
    /03-blue-hour\.webp/,
  )
  assert.ok(await fallback.locator('.fallback-data').isVisible())
  await fallback.close()
  assert.deepEqual(issues, [])
  console.log('Build contents, text fallback and clean browser logs passed')
} finally {
  await browser.close()
  server.httpServer.close()
  if (server.httpServer.listening) await once(server.httpServer, 'close')
}
