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
const ids = ['top', 'waste', 'hidden', 'shape', 'tests', 'light', 'pixels', 'proof', 'research', 'play']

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
  await page.getByRole('navigation').getByRole('link', { name: 'Research', exact: true }).click()
  await page.waitForFunction(() => document.getElementById('research').classList.contains('on'))
  await page.getByRole('link', { name: 'How we test', exact: true }).waitFor()
  assert.match(page.url(), /#research$/)
  await page.goBack()
  await page.waitForFunction(() => document.getElementById('top').classList.contains('on'))
})

await check('old bookmarks lead to the research section', async page => {
  await open(page, '#labs')
  await page.waitForSelector('#research.on')
  assert.match(page.url(), /#research$/)
  assert.equal(await page.locator('header [aria-current]').innerText(), 'Research')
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
  await page.evaluate(() => document.getElementById('research').scrollIntoView({ behavior: 'instant' }))
  await page.waitForFunction(() => document.getElementById('research').classList.contains('on'))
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

await check('a failed network download after startup restores the static page', async page => {
  await page.route('**/pixels.json', route => route.fulfill({ status: 503 }))
  await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/pixels.json') && r.status() === 503),
    page.goto(url),
  ])
  await page.waitForFunction(() => !document.documentElement.classList.contains('live'))
  await readable(page)
  assert.ok(await page.locator('#stage').isHidden())
  assert.equal(await page.locator('#research h2 .word > span').first().evaluate(el => getComputedStyle(el).transform), 'none')
  await page.locator('header a[href="#research"]').click()
  await page.waitForFunction(() => document.querySelector('#research h2').getBoundingClientRect().top < innerHeight)
})

await check('a phone jumps to the research heading with room for the header', async page => {
  await open(page)
  await page.locator('header a[href="#research"]').click()
  await page.waitForSelector('#research.on')
  await page.waitForFunction(() => document.activeElement?.id === 'research')
  const heading = await page.locator('#research h2').boundingBox()
  const header = await page.locator('header').boundingBox()
  assert.ok(heading.y > header.y + header.height && heading.y < 300, JSON.stringify(heading))
  assert.ok(await page.locator('#research .actions a[href="./platform.html#evaluation"]').isVisible())
}, { viewport: { width: 390, height: 844 }, hasTouch: true })

await check('on phones the comparison stops before its caption and works from the keyboard', async page => {
  await open(page, '#proof')
  const line = page.getByRole('slider')
  await line.waitFor()
  await page.waitForTimeout(800)
  const slider = await line.boundingBox()
  const title = await page.locator('#proof h2').boundingBox()
  assert.ok(slider.y + slider.height < title.y, JSON.stringify([slider, title]))
  for (const [key, value] of [['Home', 2], ['ArrowUp', 4], ['End', 98], ['ArrowDown', 96]]) {
    await line.press(key)
    assert.equal(await line.getAttribute('aria-valuenow'), String(value))
    assert.equal(await line.getAttribute('aria-valuetext'), value + '% Blender, ' + (100 - value) + '% live')
  }
  await page.locator('#proof a[href="./method.html#motion"]').click()
  await page.waitForURL('**/method.html#motion')
  await page.locator('#camera.enhanced').waitFor()
}, { viewport: { width: 360, height: 640 }, hasTouch: true })

for (const width of [1440, 390, 320])
  await check('the camera test works at ' + width, async (page, problems) => {
    await page.goto(url + 'method.html#motion')
    const line = page.getByRole('slider')
    await line.waitFor()
    await line.press('ArrowLeft')
    assert.equal(await line.inputValue(), '49')
    assert.equal(await line.getAttribute('aria-valuetext'), '49% Blender, 51% WebGL')
    for (const x of [-10, 0, 40, 10]) {
      await page.locator('.positions input[value="' + x + '"]').click()
      await page.waitForFunction(n => {
        const expected = document.querySelector('.positions input:checked')
        const left = document.querySelector('#camera .reference')
        const right = document.querySelector('#camera .web')
        return left.src.endsWith('cycles-' + n + '.avif') && right.src.endsWith('web-' + n + '.avif')
          && expected.getAttribute('aria-label').endsWith(document.querySelector('#camera output b').textContent)
      }, x)
    }
    const toggle = page.locator('#camera button')
    await toggle.click()
    await page.locator('img.gap').waitFor()
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
    await toggle.click()
    await line.waitFor()
    assert.equal(await line.inputValue(), '49')
    await page.locator('#motion summary').first().click()
    assert.equal(await page.locator('table tbody tr').count(), 9)
    await page.locator('#validation summary').first().click()
    for (const img of await page.locator('img[loading=lazy]').all()) {
      await img.scrollIntoViewIfNeeded()
      // Firefox schedules the lazy fetch after the intersection callback.
      await page.waitForFunction(src => Array.from(document.images).some(i => i.src === src && i.naturalWidth > 0), await img.evaluate(i => i.src))
    }
    await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="./"]')].map(a => a.href.split('#')[0]))
    for (const link of new Set(links)) assert.ok((await page.request.get(link)).ok(), link)
    assert.deepEqual(problems, [])
  }, { viewport: { width, height: 844 } })

await check('a missing camera pair retains the previously loaded view', async page => {
  await page.route('**/web--20.avif', route => route.fulfill({ status: 404 }))
  await page.goto(url + 'method.html')
  await page.locator('#camera.enhanced').waitFor()
  await page.locator('.positions input[value="-20"]').click()
  await page.getByText(/could not load/).waitFor()
  assert.ok(await page.locator('.positions input[value="10"]').isChecked())
  assert.match(await page.locator('img.web').getAttribute('src'), /web-10\.avif$/)
  await page.locator('.positions input[value="0"]').click()
  await page.waitForFunction(() => document.querySelector('#camera output').textContent.includes('Center'))
})

for (const failed of [true, false])
  await check('the static camera pair survives ' + (failed ? 'missing data' : 'disabled JavaScript'), async page => {
    if (failed) await page.route('**/data/sweep.json', route => route.fulfill({ status: 503 }))
    await page.goto(url + 'method.html#motion')
    if (failed) await page.getByText(/interactive data is unavailable/).waitFor()
    const frames = page.locator('#camera img')
    assert.equal(await frames.count(), 2)
    const [a, b] = await Promise.all([frames.first().boundingBox(), frames.last().boundingBox()])
    assert.ok(a.width > 100 && b.x >= a.x + a.width)
    assert.ok(await page.locator('#validation h2').isVisible())
  }, { javaScriptEnabled: failed, viewport: { width: 360, height: 640 } })

for (const width of [1440, 390, 320])
  await check('the platform explains all integrations at ' + width, async (page, problems) => {
    await page.goto(url + 'platform.html')
    const line = page.getByRole('slider')
    await line.waitFor()
    const bounds = await page.locator('#sculpture canvas').boundingBox()
    assert.ok(bounds.width > 250 && bounds.height > 180)
    await line.press('Home')
    await page.waitForFunction(() => document.querySelector('#sculpture input').getAttribute('aria-valuetext') === '0% shaded')
    const canvas = page.locator('#sculpture canvas')
    const wire = PNG.sync.read(await canvas.screenshot())
    await line.press('End')
    await page.waitForFunction(() => document.querySelector('#sculpture input').getAttribute('aria-valuetext') === '100% shaded')
    assert.ok(gap(wire, PNG.sync.read(await canvas.screenshot())) > 8)
    await page.getByRole('link', { name: 'Explore the plan' }).click()
    assert.match(page.url(), /#integrations$/)
    assert.deepEqual(await page.locator('article h3').allTextContents(), ['Blender', 'Unity', 'Unreal Engine'])
    await page.getByRole('link', { name: 'How we test' }).click()
    assert.match(page.url(), /#evaluation$/)
    assert.equal(await page.locator('#criteria dd').count(), 2)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="./"]')].map(a => a.href.split('#')[0]))
    for (const link of new Set(links)) assert.ok((await page.request.get(link)).ok(), link)
    assert.deepEqual(problems, [])
  }, { viewport: { width, height: 844 }, reducedMotion: 'reduce' })

await check('the company vision and platform still work without JavaScript', async page => {
  await page.goto(url)
  await page.locator('#top .button').click()
  await page.waitForURL('**/platform.html')
  assert.ok(await page.locator('#sculpture .fallback').isVisible())
  assert.ok(await page.getByRole('slider').isHidden())
  await page.getByRole('link', { name: 'How we test' }).click()
  assert.match(page.url(), /#evaluation$/)
  assert.ok(await page.getByRole('heading', { name: 'What we measure' }).isVisible())
}, { javaScriptEnabled: false, viewport: { width: 390, height: 844 } })

await check(
  'the lens can be assembled, rotated and restored without continuous motion',
  async (page, problems) => {
    await page.goto(url + 'platform.html')
    const surface = page.locator('#sculpture canvas')
    const key = page.getByRole('button', { name: 'Assemble lens' })
    await key.waitFor()
    const shot = async () => PNG.sync.read(await surface.screenshot())
    const initial = await shot()
    await key.click()
    await page.getByRole('button', { name: 'Explode lens' }).waitFor()
    const joined = await shot()
    assert.ok(gap(initial, joined) > 10)
    await surface.press('ArrowRight')
    assert.ok(gap(joined, await shot()) > 2)
    await page.getByRole('button', { name: 'Reset lens' }).click()
    await key.waitFor()
    assert.ok(gap(initial, await shot()) < 1)
    const loupe = page.getByRole('checkbox', { name: 'Magnify the lens rim' })
    await page.getByRole('radio', { name: /Coarse/ }).check()
    await loupe.check()
    const coarse = page.locator('img[src$="sample-12.webp"]')
    assert.ok(await coarse.isVisible())
    assert.ok(await coarse.evaluate((i) => getComputedStyle(i).transform !== 'none'))
    await page.getByRole('radio', { name: /Reduced/ }).check()
    assert.ok(await coarse.isHidden())
    assert.ok(await page.locator('img[src$="sample-36.webp"]').isVisible())
    assert.deepEqual(problems, [])
  },
  { reducedMotion: 'reduce', viewport: { width: 1190, height: 860 } },
)

await check(
  'mobile menu, solid software marks and expandable integration notes',
  async (page, problems) => {
    await page.goto(url + 'platform.html')
    const menu = page.getByRole('button', { name: 'Open navigation' })
    await menu.click()
    await page.getByRole('navigation').getByRole('link', { name: 'Research' }).focus()
    await page.keyboard.press('Escape')
    assert.ok(await page.getByRole('navigation').isHidden())
    assert.ok(await menu.evaluate((b) => b === document.activeElement))
    for (const panel of await page.locator('.tracks article').all()) {
      const mark = panel.locator('.mark')
      const logo = await mark.boundingBox(),
        card = await panel.boundingBox()
      assert.ok(logo.x + logo.width > card.x + card.width - 40 && logo.y < card.y + 60)
      assert.ok(
        await mark.evaluate(async (i) => {
          await i.decode()
          const canvas = document.createElement('canvas')
          canvas.width = i.naturalWidth
          canvas.height = i.naturalHeight
          const context = canvas.getContext('2d')
          context.drawImage(i, 0, 0)
          const data = context.getImageData(0, 0, canvas.width, canvas.height).data
          return (
            getComputedStyle(i).opacity === '1' &&
            data.every((x, n) => n % 4 !== 3 || x === 255) &&
            data.some((x, n) => n % 4 === 0 && x < 120)
          )
        }),
      )
      await panel.locator('summary').click()
      assert.ok(await panel.locator('details p').isVisible())
    }
    assert.deepEqual(problems, [])
  },
  { viewport: { width: 390, height: 800 }, hasTouch: true },
)

await check('the three views share a playhead and the camera clip can be scrubbed', async (page, problems) => {
  await page.goto(url + 'method.html#validation')
  const test = page.locator('#travel')
  await test.locator('summary').click()
  const clip = test.locator('video')
  const renderer = test.getByRole('radio', { name: 'Original' })
  if (!await clip.evaluate(el => el.canPlayType('video/mp4'))) {
    assert.ok(await clip.evaluate(el => el.controls))
    assert.ok(await test.getByRole('link', { name: /Three views/ }).isVisible())
    return
  }
  await page.waitForFunction(() => document.querySelector('video').readyState >= 2)
  assert.equal(await clip.evaluate(el => el.duration), 2)
  assert.equal(await clip.evaluate(el => el.videoWidth), 3204)
  assert.equal(await clip.evaluate(el => el.videoHeight), 720)
  const seek = test.getByRole('slider')
  await seek.press('End')
  await page.waitForFunction(() => {
    const vid = document.querySelector('video')
    return !vid.seeking && vid.currentTime > 1.9
  })
  const prior = await clip.evaluate(el => el.currentTime)
  await renderer.check()
  assert.equal(await clip.evaluate(el => el.currentTime), prior)
  assert.match(await clip.getAttribute('aria-label'), /Original WebGL/)
  await seek.press('Home')
  await page.waitForFunction(() => document.querySelector('video').currentTime < 0.05)
  const play = test.getByRole('button')
  await play.click()
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.1)
  await test.locator('summary').click()
  await page.waitForFunction(() => document.querySelector('video').paused)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(problems, [])
}, { viewport: { width: 390, height: 844 } })

await check(
  'the camera loupe stays registered and the three crops magnify together',
  async (page, problems) => {
    await page.goto(url + 'method.html')
    const camera = page.locator('#camera.enhanced')
    const loupe = camera.getByRole('checkbox', { name: 'Magnify the leaves' })
    await loupe.check()
    const images = camera.locator('.frames img')
    const [left, right] = await Promise.all([images.first().boundingBox(), images.last().boundingBox()])
    const size = await camera.locator('.frames').boundingBox()
    assert.deepEqual(left, right)
    assert.ok(left.width > 2 * size.width)
    await camera.getByRole('button').click()
    await camera.locator('img.gap').waitFor()
    assert.ok(await loupe.isChecked())
    const clip = page.locator('.leaf')
    await clip.scrollIntoViewIfNeeded()
    const zoom = clip.getByRole('checkbox')
    await zoom.waitFor()
    await zoom.check()
    await zoom.press('ArrowDown')
    await zoom.press('ArrowRight')
    const samples = await clip.locator('.crops span').evaluateAll((cells) =>
      cells.map((cell) => {
        const box = cell.getBoundingClientRect()
        const parent = cell.parentElement.getBoundingClientRect()
        return [box.x - parent.x, box.y - parent.y, box.width / parent.width]
      }),
    )
    assert.equal(samples.length, 3)
    assert.ok(
      samples.every(
        ([x, y, scale]) =>
          Math.abs(x - samples[0][0]) < 1 && Math.abs(y - samples[0][1]) < 1 && Math.abs(scale - 2) < 0.001,
      ),
      JSON.stringify(samples),
    )
    assert.deepEqual(problems, [])
  },
  { viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' },
)

await check('each validation position and workload shows the recorded numbers', async (page, problems) => {
  await page.goto(url + 'method.html#validation')
  const data = await (await page.request.get(url + 'data/validation.json')).json()
  const busy = await (await page.request.get(url + 'data/validation-busy.json')).json()
  await page.locator('.errors .bars label').last().waitFor()
  const poses = page.locator('.bars input')
  assert.equal(await poses.count(), data.error.rows.length)
  for (const [i, r] of data.error.rows.entries()) {
    await poses.nth(i).check()
    assert.deepEqual(await page.locator('.errors .key span').allTextContents(), [
      'Original ' + r.before.toFixed(2),
      'Revised ' + r.after.toFixed(2),
    ])
  }
  for (const [name, source] of [
    ['Shared GPU', busy],
    ['Test alone', data],
  ]) {
    await page.getByRole('radio', { name }).check()
    assert.deepEqual(
      await page.locator('.timing b').allTextContents(),
      [source.timing.medianBefore, source.timing.medianAfter].map((v) => v.toFixed(2) + ' ms'),
    )
  }
  assert.deepEqual(problems, [])
})

await check(
  'the frame trace follows the same samples as the film',
  async (page, problems) => {
    await page.goto(url + 'method.html#travel')
    const movie = page.locator('#travel')
    if (!(await movie.locator('video').evaluate((el) => el.canPlayType('video/mp4')))) return
    await movie.locator('.trace').waitFor()
    const track = movie.getByRole('slider')
    const data = await (await page.request.get(url + 'data/motion.json')).json()
    for (const index of [0, 1, 17, 24, 33, 47]) {
      await track.evaluate((el, n) => {
        el.value = String(n)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }, index + 1)
      await page.waitForFunction((frame) => {
        const v = document.querySelector('#travel video')
        return !v.seeking && Math.abs(v.currentTime * 24 - frame - 0.5) < 0.1
      }, index)
      const r = data.rows[index]
      assert.deepEqual(await movie.locator('.trace dd').allTextContents(), [r.before.toFixed(2), r.after.toFixed(2)])
      assert.equal(await movie.locator('output').textContent(), index + 1 + ' / 48')
    }
    assert.deepEqual(problems, [])
  },
  { viewport: { width: 390, height: 844 } },
)

await check('missing secondary data keeps the report and player usable', async (page) => {
  for (const file of ['motion.json', 'validation.json', 'validation-busy.json']) {
    await page.route('**/data/' + file, (r) => r.fulfill({ status: 503 }))
  }
  await page.goto(url + 'method.html#travel')
  await page.locator('#camera.enhanced').waitFor()
  assert.ok(await page.locator('#validation .findings h3').first().isVisible())
  assert.ok(await page.locator('.errors').isHidden())
  assert.ok(await page.locator('.workload').isHidden())
  assert.ok(await page.locator('.trace').isHidden())
  assert.ok(await page.locator('#travel video').isVisible())
})

for (const [ok, name] of results) console.log(ok ? '✔' : '✖', name)
await browser.close()
await server?.close()
process.exit(results.every(([ok]) => ok) ? 0 : 1)
