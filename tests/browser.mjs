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
  page.setDefaultTimeout(14000)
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
      Math.abs((9 * scrollY) / (document.documentElement.scrollHeight - innerHeight) - position) < 0.003,
    p,
  )
}

const span = (page) => page.evaluate(() => (document.documentElement.scrollHeight - innerHeight) / 9)
async function held(page, expected, delay = 430) {
  await page.waitForFunction((px) => Math.abs(scrollY - px) < 1, expected)
  await wait(delay)
  assert.ok(Math.abs((await page.evaluate(() => scrollY)) - expected) < 1, 'Scroll moved without input')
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
const ids = ['03', '07', '05', '06', '01', '04', '02', '08', '09']
async function copy(page, i) {
  const selector = i === 0 ? '#opening' : i === 'study' ? '#assembly' : '#field'
  await page.waitForFunction(
    ([s, id]) => {
      const el = document.querySelector(s)
      return !el.hidden && Number(getComputedStyle(el).opacity) > 0.99 && (!id || el.dataset.scene === id)
    },
    [selector, i > 0 ? ids[i] : null],
  )
  const { width, height } = page.viewportSize()
  const footer = await page.locator('footer').boundingBox()
  const header = await page.locator('header').boundingBox()
  const items = i === 0 ? '#opening p' : i === 'study' ? '.findings, [data-part]' : '.field-note'
  for (const el of await page.locator(items).all()) {
    const bounds = await el.boundingBox()
    assert.ok(
      bounds && bounds.x >= -0.5 && bounds.x + bounds.width <= width + 0.5,
      'Clip in chapter ' + i + ' at ' + width + '×' + height,
    )
    assert.ok(
      bounds.y + bounds.height <= footer.y + 1 && bounds.y >= header.y + header.height - 1,
      'Header/footer overlap in chapter ' +
        i +
        ' at ' +
        width +
        '×' +
        height +
        ' ' +
        JSON.stringify({ bounds, header, footer }),
    )
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  if (i > 0) assert.match(await page.locator('#field .totals').textContent(), /→.*triangles/)
}

// With ambient motion disabled, returning to the same scroll position
// should reproduce the entire rendered form, down to individual pixels.
async function still(page, fraction) {
  await page.evaluate(async (p) => {
    scrollTo(0, Math.round((p * (document.documentElement.scrollHeight - innerHeight)) / 9))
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
  assert.equal(await page.locator('section:visible').count(), 2)
  await page.evaluate(() => window.restoreScene())
  await page.waitForSelector('body.ready')
  await copy(page, 1)
  assert.ok((await sample(page)) > 5, 'Recovered scene must render in color')
  console.log('Restored the active chapter after a lost WebGL context')
}

const stops = Array.from({ length: 9 }, (_, i) => i)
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
  await page.locator('.audit-open').click()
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
  await copy(page, 'study')
  console.log('Checked dynamic overlap, chain magnification, tuned control and data download')
}

async function gallery(page, chapterNumber) {
  const offset = await page.evaluate(() => scrollY)
  await page.locator('#scenes-open').click()
  await page.waitForFunction(() => document.querySelectorAll('.scene-choice:enabled').length === 9)
  assert.equal(await page.locator('.gallery-stage canvas').count(), 1)
  await page.locator('.scene-choice').nth(1).click()
  await page.waitForSelector('#scenes.viewing')
  await page.locator('#view-mesh').click()
  assert.equal(await page.locator('#view-mesh').getAttribute('aria-pressed'), 'true')
  await page.locator('#view-next').click()
  assert.match(await page.locator('#scenes-title').textContent(), /03 \/ 09/)
  await page.keyboard.press('9')
  assert.match(await page.locator('#scenes-title').textContent(), /09 \/ 09/)
  await page.keyboard.press('Escape')
  await page.waitForSelector('#scenes:not(.viewing) .scene-choice')
  await page.locator('.scene-choice').nth(4).click()
  await page.locator('#all-scenes').click()
  await page.locator('#scenes-close').click()
  await page.waitForSelector('#stage canvas')
  assert.equal(await page.evaluate(() => scrollY), offset)
  await copy(page, chapterNumber)
  console.log('All nine live Blender choices, controls and return position passed')
}
async function jump(page, p) {
  await page.evaluate((t) => scrollTo(0, ((document.documentElement.scrollHeight - innerHeight) * t) / 9), p)
  await chapter(page, p)
}
async function desktop() {
  const page = await open({ viewport: { width: 1366, height: 800 } })
  await chapter(page, 0)
  const resources = () =>
    page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()))
  assert.ok(!(await resources()).some((s) => ['source.kyo', 'control.kyo', '05.kyo', 'acer.kyo'].includes(s)))
  assert.ok((await sample(page)) > 15, 'Expected Blue Hour in color')
  const top = { x: 490, y: 385, width: 386, height: 84 }
  const water = { ...top, y: 493 }
  const a = await pixels(page, top),
    b = await pixels(page, water)
  await wait(510)
  const stationary = change(a, await pixels(page, top)),
    moving = change(b, await pixels(page, water))
  assert.ok(moving > 0.05 && moving > stationary, 'Reflected type failed ' + [stationary, moving])
  await page.locator('#display').click()
  await wait(840)
  assert.ok((await sample(page)) < 13, 'Wireframe must remove color')
  await page.mouse.wheel(0, 5)
  await held(page, 5)
  await page.mouse.wheel(0, -5)
  await held(page, 0, 100)
  await page.locator('#display').click()
  await wait(810)
  assert.ok((await sample(page)) > 15)
  for (const amount of [18, 58, 101, 77, 39, 18, 7, 3, 1]) {
    await page.mouse.wheel(0, amount)
    await wait(18)
  }
  await held(page, 322, 800)
  assert.ok((await sample(page)) < 1, 'Wheel stopped in the mesh')
  await page.mouse.wheel(0, -64)
  await held(page, 258)
  await page.mouse.wheel(0, Math.round(await span(page)) - 258)
  await chapter(page, 1)
  assert.equal(await page.locator('body.inspecting').count(), 0)
  assert.equal(await page.locator('#field').getAttribute('data-scene'), '07')
  await page.locator('#workflow-open').click()
  await page.locator('.editor-stage canvas').waitFor()
  await page.locator('#study-open').click()
  await copy(page, 'study')
  assert.equal(await page.locator('[data-part]:visible').count(), 5)
  assert.equal(await page.locator('.leaders circle').count(), 5)
  assert.equal(await page.locator('.leaders path').count(), 5)
  const light = await pixels(page, { x: 630, y: 267, width: 201, height: 233 })
  const lit = light.filter((v, i) => i % 4 === 0 && v > 176 && v > light[i + 2] + 22).length
  assert.ok(lit > 2700, 'Lamp must arrive illuminated ' + lit)
  await page.waitForSelector('#display[aria-label="Render in color"]')
  await wait(1600)
  const wire = await sample(page)
  assert.ok(wire < 13, 'Mesh cycle should reveal the topology ' + wire)
  await page.locator('#cycle').click()
  await page.waitForSelector('#cycle[aria-label="Play mesh cycle"]')
  const crop = { x: 585, y: 108, width: 292, height: 541 }
  await page.mouse.move(340, 650)
  await wait(550)
  const optimized = await pixels(page, crop)
  await page.locator('#compare').click()
  await page.waitForSelector('#compare[aria-pressed="true"]')
  await wait(800)
  const source = await pixels(page, crop)
  assert.ok(change(optimized, source) > 0.023, 'Source density must differ')
  await page.locator('#compare').click()
  await page.mouse.move(340, 650)
  await wait(750)
  const back = await pixels(page, crop)
  assert.ok(change(optimized, back) < 0.08, 'Returning to fitted lamp failed ' + change(optimized, back))
  await page.mouse.move(1080, 300)
  await wait(410)
  assert.ok(change(back, await pixels(page, crop)) > 0.1, 'Pointer failed to move camera')
  const start = await pixels(page, crop)
  await page.keyboard.press('ArrowRight')
  await wait(330)
  assert.ok(change(start, await pixels(page, crop)) > 0.1, 'Keyboard orbit failed')
  for (const key of ['chain', 'eaves', 'paper', 'frame', 'lotus']) {
    await page.locator('[data-part="' + key + '"]').click()
    await wait(250)
    assert.equal(await page.locator('[data-part][aria-pressed=true]').count(), 1)
  }
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[data-part][aria-pressed=true]').count(), 0)
  await page.locator('#power').click()
  const budget = await page.locator('#stage canvas').evaluate((c) => c.width * c.height)
  assert.ok(budget <= 921600)
  await checkAudit(page)
  await page.locator('#index-open').click()
  assert.match(await page.locator('#live-budget').textContent(), /779,934/)
  await page.keyboard.press('Escape')
  await page.locator('#cycle').click()
  await gallery(page, 'study')
  console.log('Desktop reflection, automatic material cycle, labels, orbit and source passed')
  await page.mouse.wheel(0, 66)
  await held(page, Math.round(await span(page)) + 66)
  assert.equal(await page.locator('body.inspecting').count(), 0)
  await page.keyboard.press('PageDown')
  await chapter(page, 2)
  const mid = { x: 378, y: 128, width: 510, height: 389 }
  const initial = await pixels(page, mid)
  await page.mouse.move(1120, 440)
  await wait(490)
  assert.ok(change(initial, await pixels(page, mid)) > 0.05, 'The camera must respond outside the first view')
  await page.keyboard.press('PageUp')
  await chapter(page, 1)
  for (let i = 2; i <= 8; i++) {
    if (i % 2) await page.locator('#advance').click()
    else await page.keyboard.press('PageDown')
    await chapter(page, i)
    assert.ok((await sample(page)) > 5, 'No shader output at ' + i)
  }
  await still(page, 8.52)
  await page.waitForFunction(
    () => document.querySelector('#field').hidden && document.querySelector('#opening').style.opacity === '0',
  )
  assert.ok((await sample(page)) < 1, 'Replay must pass through the unpainted stone-to-bronze geometry')
  await still(page, 9)
  await copy(page, 0)
  await atStop(page, 9)
  await page.locator('#advance').click()
  await chapter(page, 0)
  assert.ok((await sample(page)) > 15, 'The opening film must be restored after the last scene')
  await page.keyboard.press('End')
  await chapter(page, 8)
  await page.keyboard.press('Home')
  await chapter(page, 0)
  await page.close()
  console.log('All nine scroll positions, reverse transition, Home, End and replay passed')
}
async function recovery() {
  const frozen = await open({ viewport: { width: 940, height: 575 }, reducedMotion: 'reduce' })
  await frozen.mouse.click(644, 202)
  await chapter(frozen, 0)
  await frozen.keyboard.press('ArrowRight')
  await chapter(frozen, 1)
  await still(frozen, 0.83)
  await frozen.reload()
  await frozen.waitForSelector('body.ready')
  await chapter(frozen, 0)
  await frozen.waitForFunction(() =>
    performance.getEntriesByType('resource').some((r) => r.name.endsWith('views/07-light.webp')),
  )
  await wait(650)
  for (const p of [0, 0.08, 0.33, 0.61, 0.83]) {
    const before = await still(frozen, p)
    assert.ok(before.equals(await still(frozen, p)), 'Stationary camera moved at ' + p)
    assert.ok(!before.equals(await still(frozen, p + 0.016)), 'Camera remained fixed at ' + p)
    assert.ok(before.equals(await still(frozen, p)), 'Reversing scroll changed pixels at ' + p)
  }
  const wires = await still(frozen, 0.408)
  assert.equal(await frozen.locator('#advance span').textContent(), 'Next scene')
  await frozen.getByRole('button', { name: 'View solid shading' }).click()
  await atStop(frozen, 0.408)
  const shaded = await still(frozen, 0.408)
  assert.ok(change(wires, shaded) > 0.01, 'Solid shading should hide the construction lines')
  await frozen.locator('#display').click()
  await atStop(frozen, 0.408)
  assert.ok(wires.equals(await still(frozen, 0.408)), 'Switching the grid changed the pose')
  await jump(frozen, 1)
  await testRecovery(frozen)
  await frozen.close()
  console.log('Reversible camera and reduced motion passed')
}
async function morphs() {
  const page = await open({ viewport: { width: 940, height: 575 }, reducedMotion: 'reduce' })
  // Observe the real linked programs, draw calls and depth state. Do not
  // rely on labels, screenshots alone or instrumentation in the app.
  await page.evaluate(() => {
    const gl = document.querySelector('#stage canvas').getContext('webgl2')
    window.survey = []
    window.frame = []
    const inspect = (name, count, instances) => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM)
      const value = (key) => {
        const location = gl.getUniformLocation(program, key)
        return location === null ? null : gl.getUniform(program, location)
      }
      const step = value('uTurn') !== null ? value('uStep') : null
      const samplers = []
      for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
        const u = gl.getActiveUniform(program, i)
        if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY].includes(u.type)) samplers.push(u.name)
      }
      const view = value('viewMatrix')
      const projection = value('projectionMatrix')
      const screen = !gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
      window.survey.push({
        name,
        count,
        instances,
        step,
        samplers: samplers.sort(),
        screen,
        cameras: step !== null && Boolean(value('uStart')) && Boolean(value('uEnd')),
        yaw: view && Math.atan2(view[8], view[0]),
        focal: projection && projection[0],
        depth: gl.isEnabled(gl.DEPTH_TEST) && gl.getParameter(gl.DEPTH_WRITEMASK),
        blending: gl.isEnabled(gl.BLEND),
        stems: ['stemA', 'stemB'].every((key) => {
          const loc = gl.getAttribLocation(program, key)
          return loc >= 0 && gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_ENABLED)
        }),
        attributes: ['baseA', 'oneA', 'twoA', 'baseB', 'oneB', 'twoB'].every((key) => {
          const loc = gl.getAttribLocation(program, key)
          return loc >= 0 && gl.getVertexAttrib(loc, gl.VERTEX_ATTRIB_ARRAY_ENABLED)
        }),
      })
      // Capture every draw since the preceding screen resolve. A third
      // scene pass cannot hide behind the final few expected calls.
      if (screen) {
        window.frame = window.survey
        window.survey = []
      }
    }
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[name].bind(gl)
      gl[name] = (...args) => {
        const indexed = name.startsWith('drawElements')
        inspect(name, args[indexed ? 1 : 2], name.includes('Instanced') ? args[indexed ? 4 : 3] : 1)
        draw(...args)
      }
    }
  })
  for (let i = 0; i < 9; i++) {
    await jump(page, i)
    // A cold worker may still be preparing the next topology.
    await still(page, i + 0.31)
    await page.waitForFunction(() => window.frame.some((d) => typeof d.step === 'number' && d.step > 0))
    let previous = null
    const capture = async (q) => {
      await page.evaluate(() => {
        window.survey = []
        window.frame = []
      })
      const frame = await still(page, i + q)
      const records = await page.evaluate(() => window.frame)
      const geometry = records.filter((d) => d.step !== null)
      assert.equal(records.length, 3, 'Only solid, leaf and lighting draws during ' + (i + q))
      assert.equal(geometry.length, 2, 'Expected a single solid and leaf batch at ' + (i + q))
      const current = geometry[0]
      assert.ok(current.step > 0 && current.step < 1)
      if (previous) {
        assert.equal(current.focal, previous.focal, 'No zoom during rotation')
        assert.ok(
          (q - previous.q) * (current.yaw - previous.yaw) > 0.001,
          'Camera did not turn in the expected direction',
        )
        assert.ok((q - previous.q) * (current.step - previous.step) > 0.001, 'Geometry failed to evolve')
      }
      previous = { q, ...current }
      assert.ok(
        geometry.some((d) => d.count * d.instances > 90000),
        'Missing Blender geometry',
      )
      assert.ok(
        geometry.some((d) => d.instances > 5000 && d.count >= 42 && d.stems),
        'Missing leaf instances',
      )
      for (const d of geometry) {
        assert.deepEqual(d.samplers, [], 'The moving vertices and faces cannot sample a picture')
        assert.ok(d.cameras && d.attributes && d.depth && !d.blending && d.step === current.step)
        assert.equal(d.yaw, current.yaw)
        assert.equal(d.focal, current.focal)
        assert.equal(d.screen, false)
      }
      const finish = records.filter((d) => d.step === null)
      assert.ok(finish.length)
      for (const draw of finish) {
        assert.ok(draw.screen && !draw.blending, 'Unexpected secondary scene or opacity blend')
        assert.deepEqual(
          draw.samplers,
          ['uRelief', 'uSurface'],
          'Only one geometry buffer may be illuminated',
        )
      }
      assert.ok(!(await page.locator('body.inspecting').count()))
      let colored = 0
      for (let j = 0; j < frame.length; j += 4)
        if (
          Math.max(frame[j], frame[j + 1], frame[j + 2]) - Math.min(frame[j], frame[j + 1], frame[j + 2]) >
          2
        )
          colored++
      assert.ok(colored / (frame.length / 4) < 0.001, 'Expected grayscale during ' + (i + q))
      return frame
    }
    const early = await capture(0.231)
    const a = await capture(0.36),
      b = await capture(0.5),
      c = await capture(0.64)
    assert.ok(change(a, b) > 0.052 && change(b, c) > 0.052, 'Shape failed to change during ' + i)
    await capture(0.769)
    assert.ok(change(c, await capture(0.64), 2) < 0.0005, 'Forward/reverse geometry mismatch at ' + i + '.64')
    assert.ok(change(b, await capture(0.5), 2) < 0.0005, 'Reverse changed the same pose at ' + i + '.5')
    assert.ok(change(a, await capture(0.36), 2) < 0.0005, 'Reverse changed the first pose at ' + i + '.36')
    assert.ok(change(early, await capture(0.231), 2) < 0.0005, 'First geometry changed at ' + i + '.231')
    await page.evaluate(() => {
      window.survey = []
      window.frame = []
    })
  }
  await page.close()
  console.log('All nine turns rotate one opaque, texture-free morph with moving vertices in both directions')
}

async function mobile() {
  const phone = await open({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  })
  await copy(phone, 0)
  const client = await phone.context().newCDPSession(phone)
  const finger = (type, y, x = 214) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x, y }] : [] })
  await finger('touchStart', 712)
  for (let step = 0; step < 6; step++) {
    await finger('touchMove', 705 - step * 9)
    await wait(22)
  }
  await finger('touchEnd')
  await held(phone, 52)
  await phone.keyboard.press('ArrowRight')
  await chapter(phone, 1)
  const length = await span(phone)
  await finger('touchStart', 206, 278)
  for (let step = 0; step < 7; step++) await finger('touchMove', 206 + step, 268 - step * 18)
  await finger('touchEnd')
  const shifted = Math.round(length * (1 + 118 / (390 * 0.78)))
  await held(phone, shifted)
  await finger('touchStart', 206, 100)
  for (let step = 0; step < 7; step++) await finger('touchMove', 206 - step, 110 + step * 20)
  await finger('touchEnd')
  await held(phone, Math.round(shifted - (length * 130) / (390 * 0.78)))
  await phone.keyboard.press('ArrowRight')
  await chapter(phone, 1)
  await phone.locator('#index-open').tap()
  await phone.locator('#motion').tap()
  await phone.locator('#index-close').tap()
  assert.equal(await phone.evaluate(() => document.documentElement.dataset.motion), 'reduced')
  await phone.locator('#advance').tap()
  await chapter(phone, 2)
  await gallery(phone, 2)
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [768, 1024],
    [844, 390],
    [940, 575],
    [1280, 720],
    [1440, 900],
  ]) {
    await phone.setViewportSize({ width, height })
    await wait(130)
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8]) await jump(phone, i)
  }
  await phone.close()
  console.log('Touch, camera gestures and seven responsive sizes passed')
}
async function scrub() {
  const page = await open({ viewport: { width: 1140, height: 760 }, reducedMotion: 'no-preference' })
  // Observe the exact GPU pose, not just the page offset. A CSS scroll
  // bar can stay put while a separate animation completes the turn.
  await page.evaluate(() => {
    const gl = document.querySelector('#stage canvas').getContext('webgl2')
    const submit = gl.drawElementsInstanced.bind(gl)
    window.submissions = 0
    gl.drawElementsInstanced = (...args) => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM)
      const value = (name) => gl.getUniform(program, gl.getUniformLocation(program, name))
      if (args[4] && gl.getUniformLocation(program, 'uTurn')) {
        window.submissions++
        window.pose = {
          step: value('uStep'),
          view: [...value('viewMatrix')],
          a: [...value('uStart')],
          b: [...value('uEnd')],
          light: [...value('uLamp')],
        }
      }
      return submit(...args)
    }
  })
  const observe = () => page.evaluate(() => ({ n: window.submissions, p: window.pose }))
  const distance = await span(page)
  const target = Math.round(distance * 0.413)
  await page.mouse.wheel(0, target)
  await page.waitForFunction(() => window.pose?.step > 0)
  await held(page, target, 550)
  const initial = await observe()
  await held(page, target, 1850)
  assert.deepEqual(await observe(), initial, 'A settled scroll must park the renderer at precisely this pose')
  await page.mouse.wheel(0, 1)
  await held(page, target + 1, 100)
  const single = await observe()
  assert.ok(single.p.step > initial.p.step)
  assert.notDeepEqual(single.p.view, initial.p.view)
  await held(page, target + 1)
  assert.deepEqual(await observe(), single, 'A one-pixel tick continued without input')
  await page.mouse.wheel(0, -1)
  await held(page, target, 100)
  assert.deepEqual((await observe()).p, initial.p, 'Reversing one pixel must restore the original geometry')
  await page.mouse.move(1000, 480)
  await held(page, target, 1250)
  const moved = await observe()
  assert.equal(moved.p.step, initial.p.step, 'Pointer parallax must not advance the morph')
  assert.notDeepEqual(moved.p.a, initial.p.a)
  assert.notDeepEqual(moved.p.b, initial.p.b)
  assert.notDeepEqual(moved.p.light, initial.p.light)
  await held(page, target)
  assert.deepEqual(await observe(), moved, 'Pointer input must settle back to idle')
  await page.setViewportSize({ width: 780, height: 980 })
  const resized = Math.round((target * (await span(page))) / distance)
  await held(page, resized, 780)
  assert.ok(Math.abs((await observe()).p.step - initial.p.step) < 0.003, 'A resize reset the fractional pose')
  await page.close()
  console.log('Normal motion holds the GPU pose, reverses one pixel, and resumes on pointer or scroll input')
}

async function trackpad() {
  const page = await open({ viewport: { width: 1152, height: 720 } })
  // A site embedded with a worker restriction still needs the same
  // geometry. Reverse a horizontal trackpad turn in the middle.
  await page.addInitScript(() => {
    window.Worker = class {
      constructor() {
        throw new DOMException('Workers disabled for test', 'SecurityError')
      }
    }
  })
  await page.reload()
  await page.waitForSelector('body.ready')
  await page.mouse.move(535, 410)
  await page.mouse.wheel(68, 3)
  await held(page, 68)
  await page.mouse.wheel(183, 4)
  await held(page, 251)
  assert.ok((await sample(page)) < 1, 'Horizontal motion should enter grayscale with no worker')
  await page.mouse.wheel(-72, 5)
  await held(page, 179)
  await page.mouse.wheel(-179, 1)
  await chapter(page, 0)
  assert.ok((await sample(page)) > 15)
  await page.mouse.wheel(Math.round(await span(page)), 1)
  await chapter(page, 1)
  assert.ok((await sample(page)) > 10)
  await page.close()
  console.log('Horizontal trackpad, mid-turn reversal and the main-thread fallback passed')
}

async function delayed() {
  for (const reducedMotion of ['no-preference', 'reduce']) await delayedRequest(reducedMotion)
}
async function delayedRequest(reducedMotion) {
  const page = await open({ viewport: { width: 1152, height: 720 }, reducedMotion })
  let resume
  const gate = new Promise((resolve) => {
    resume = resolve
  })
  await page.route('**/koyo/views/05.kyo', async (route) => {
    await gate
    await route.continue()
  })
  try {
    await page.keyboard.press('PageDown')
    await chapter(page, 1)
    const length = await span(page)
    await page.mouse.wheel(0, 233)
    await held(page, Math.round(length) + 233, 650)
    assert.match(await page.locator('#travel-status').textContent(), /Loading scene 05/)
    await copy(page, 1)
    await page.mouse.wheel(0, -233)
    await chapter(page, 1)
    assert.equal(await page.locator('#travel-status').textContent(), '')
    await page.mouse.wheel(0, 260)
    await held(page, Math.round(length) + 260)
    resume()
    await page.waitForFunction(() => document.querySelector('#field').style.opacity === '0')
    assert.equal(await page.locator('#travel-status').textContent(), '')
    await held(page, Math.round(length) + 260)
    assert.ok((await sample(page)) < 1)
    await page.keyboard.press('PageDown')
    await chapter(page, 2)
    console.log(
      'Delayed geometry only drew the latest requested scroll position with motion set to ' + reducedMotion,
    )
  } finally {
    resume()
    await page.close()
  }
}
async function adaptive() {
  const page = await open({ viewport: { width: 910, height: 600 } })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 })
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 })
    Object.defineProperty(navigator, 'connection', { value: { saveData: location.search === '?save' } })
  })
  const low = () => page.locator('#power').getAttribute('aria-pressed')
  const pixels = () => page.locator('#stage canvas').evaluate((c) => c.width * c.height)
  await page.goto(url + '?save')
  await page.waitForSelector('body.ready')
  assert.equal(await low(), 'true')
  assert.ok(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((r) => r.name.endsWith('compact/03-blue-hour.webp')),
    ),
  )

  // Drive the real render loop with slow timestamps. This deliberately
  // simulates missed frames and is independent of the performance benchmark.
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto(url)
  await page.waitForSelector('body.ready')
  await page.clock.pauseAt(new Date('2026-01-01T00:00:12Z'))
  const advance = async (n) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(48)
  }
  const initial = await pixels()
  await advance(48)
  assert.equal(await low(), 'false')
  const reduced = await pixels()
  assert.ok(reduced < initial)
  await advance(48)
  assert.equal(await low(), 'true')
  assert.ok((await pixels()) <= Math.min(reduced, 921600))
  await page.evaluate(() => document.querySelector('#budget').click())
  await advance(98)
  assert.equal(await low(), 'false', 'Automatic fallback must respect a manual override')
  await page.close()
  console.log('Data saver, slow-frame response and manual power override passed')
}
async function workflow() {
  const page = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  const dialog = page.locator('#workflow')
  const stage = page.locator('.editor-stage')
  const report = JSON.parse(readFileSync('dist/koyo/imports.json', 'utf8'))
  const imported = () =>
    page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((r) => r.name.includes('/koyo/imports'))
        .map((r) => r.name.split('/').pop()),
    )
  assert.deepEqual(await imported(), [])
  assert.match(await page.locator('#opening p').textContent(), /AI.*optimize 3D rendering for games/)
  await page.locator('[data-workflow="unreal"]').click()
  async function shown(editor, variant) {
    const name = editor.name
    await page.waitForSelector('#workflow[open] .editor-stage[aria-busy="false"] canvas')
    assert.equal(await page.locator('#method-version').textContent(), name + ' ' + editor.version)
    assert.match(await page.locator('#method-detail').textContent(), /99\.58% across 72 views/)
    assert.equal(await dialog.locator('[data-editor][aria-pressed=true]').textContent(), name)
    assert.equal(
      await dialog.locator('[data-geometry][aria-pressed=true]').getAttribute('data-geometry'),
      variant,
    )
    assert.match(await stage.getAttribute('aria-label'), new RegExp(name))
    assert.equal(await page.locator('canvas').count(), 1)
    await wait(100)
    return pixels(page, await stage.boundingBox())
  }
  const first = await shown(report.results[1], 'optimized')
  assert.deepEqual((await imported()).sort(), ['imports.json', 'unreal-optimized.kyo'])
  for (const [i, id] of ['blender', 'unreal', 'unity'].entries()) {
    const result = report.results[i]
    await page.locator('[data-editor="' + id + '"]').click()
    const opt = await shown(result, 'optimized')
    assert.ok(change(first, opt) < 0.005, 'Imported views should agree at a fixed camera')
    await page.locator('[data-geometry="source"]').click()
    const original = await shown(result, 'source')
    assert.ok(change(opt, original) > 0.012, 'Source should visibly change triangle density')
    await page.locator('[data-geometry="optimized"]').click()
    const again = await shown(result, 'optimized')
    // Chromium may composite the gradient mask one intensity level apart.
    assert.equal(again.length, opt.length)
    assert.ok(
      opt.every((value, i) => Math.abs(again[i] - value) <= 2),
      'The comparison camera moved',
    )
  }
  assert.equal(new Set(await imported()).size, 7)
  const box = await stage.boundingBox()
  const start = await pixels(page, box)
  await stage.press('ArrowRight')
  await wait(90)
  const rotated = await pixels(page, box)
  assert.ok(change(start, rotated) > 0.02)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.76, box.y + box.height * 0.7, { steps: 6 })
  await page.mouse.up()
  assert.ok(change(rotated, await pixels(page, box)) > 0.035)
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('a.method-data').click()])
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), 'utf8')), report)
  const [timings] = await Promise.all([page.waitForEvent('download'), page.locator('.method-note a').click()])
  assert.deepEqual(
    JSON.parse(readFileSync(await timings.path(), 'utf8')),
    JSON.parse(readFileSync('public/koyo/metal.json', 'utf8')),
  )
  await page.keyboard.press('Escape')
  await page.waitForSelector('#stage canvas')
  await chapter(page, 0)
  await jump(page, 4)
  await chapter(page, 4)
  await page.locator('#workflow-open').click()
  await shown(report.results[0], 'optimized')
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [844, 390],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(100)
    const bounds = await dialog.evaluate((d) => [
      d.scrollWidth - d.clientWidth,
      d.scrollHeight - d.clientHeight,
    ])
    assert.equal(bounds[0], 0, 'Workflow must not clip at ' + width)
    if (width !== 320) assert.equal(bounds[1], 0, 'Unexpected vertical overflow at ' + width + '×' + height)
    assert.ok(await stage.isVisible())
  }
  await page.locator('#workflow-close').click()
  await page.waitForSelector('#stage canvas')
  await chapter(page, 4)
  await page.close()
  console.log('All six imported meshes, camera controls, report, layouts and chapter return passed')
}
async function fallback() {
  const page = await open({ viewport: { width: 390, height: 844 } }, true)
  assert.equal(await page.locator('canvas').count(), 0)
  assert.equal(await page.locator('section:visible').count(), 2)
  assert.equal(await page.locator('#index-open').isVisible(), false)
  assert.ok(await page.locator('.fallback-data').isVisible())
  await page.close()
  console.log('WebGL unavailable fallback passed')
}
try {
  const files = readdirSync('dist', { recursive: true }).filter((f) => typeof f === 'string')
  const data = [
    'control',
    'courtyard',
    'grove',
    'lantern',
    'source',
    'space',
    'views/acer',
    ...['blender', 'unreal', 'unity'].flatMap((name) => [
      'imports/' + name + '-source',
      'imports/' + name + '-optimized',
    ]),
    ...ids.slice(1).map((id) => 'views/' + id),
  ]
  assert.deepEqual(
    files.filter((f) => f.endsWith('.kyo')).sort(),
    data.map((f) => 'koyo/' + f + '.kyo').sort(),
  )
  assert.ok(!files.some((f) => /\.(png|jpe?g|avif|gif|mp4|webm|mov|blend|zip|tar|gz)$/i.test(f)))
  assert.doesNotMatch(
    readFileSync('dist/index.html', 'utf8'),
    /<(?:img|video|picture)|mailto:|personal website|portfolio|testimonials?|clients?|drag to orbit/i,
  )
  const only = process.env.CHECK
  for (const run of [
    desktop,
    recovery,
    morphs,
    mobile,
    scrub,
    trackpad,
    delayed,
    adaptive,
    workflow,
    fallback,
  ])
    if (!only || only.includes(run.name)) await run()
  assert.deepEqual(issues, [])
  console.log('Browser checks passed. All requests were local.')
} finally {
  if (issues.length) console.error(issues)
  await browser.close()
  server.httpServer.close()
  if (server.httpServer.listening) await once(server.httpServer, 'close')
}
