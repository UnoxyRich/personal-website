// Checks the production build in a real browser. Run with: npm run test:browser
// BROWSER=webkit or BROWSER=firefox uses that engine from Playwright.
import assert from 'node:assert/strict'
import { chromium, firefox, webkit } from 'playwright-core'
import { PNG } from 'pngjs'
import { preview } from 'vite'

const engine = process.env.BROWSER ?? 'chrome'
const server = process.env.SITE ? null : await preview({ preview: { port: 5290, strictPort: true }, logLevel: 'error' })
const url = process.env.SITE ?? 'http://localhost:5290/'
const garden = url + 'garden.html'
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
    console.log('✔', name)
    results.push(true)
  } catch (error) {
    console.log('✖', name, '\n   ', String(error.message).split('\n').slice(0, 5).join('\n    '))
    results.push(false)
  }
  await context.close()
}
const open = async (page, hash = '') => {
  await page.goto(garden + hash)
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
  for (const name of ['contact@unoxyrich.ccwu.cc', 'Credits and licenses']) assert.ok(await page.getByRole('link', { name }).isVisible(), name)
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
  await page.goto(garden)
  await readable(page)
})
await check('a failed download leaves a readable page', async (page) => {
  await page.route('**/set.bin', (route) => route.fulfill({ status: 500 }))
  await page.goto(garden)
  await page.waitForFunction(() => !document.documentElement.classList.contains('live'), null, { timeout: 20000 })
  await readable(page)
})
await check('without scripts the page is still readable', async (page) => {
  await page.goto(garden)
  await page.getByRole('heading', { name: /98 of every 100/ }).waitFor()
}, { javaScriptEnabled: false })

await check('a failed network download after startup restores the static page', async page => {
  await page.route('**/pixels.json', route => route.fulfill({ status: 503 }))
  await Promise.all([
    page.waitForResponse(r => r.url().endsWith('/pixels.json') && r.status() === 503),
    page.goto(garden),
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
  assert.ok(await page.locator('#research .actions a[href="./platform.html#criteria"]').isVisible())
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
    const line = page.locator('#camera').getByRole('slider')
    await line.waitFor()
    await line.press('ArrowLeft')
    assert.equal(await line.inputValue(), '49')
    assert.equal(await line.getAttribute('aria-valuetext'), '49% Blender, 51% revised WebGL')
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
    assert.equal(await page.locator('#measurements table tbody tr').count(), 9)
    await page.locator('#validation summary').first().click()
    for (const img of await page.locator('img[loading=lazy]').all()) {
      await img.scrollIntoViewIfNeeded()
      // Firefox schedules the lazy fetch after the intersection callback.
      await page.waitForFunction(src => Array.from(document.images).some(i => i.src === src && i.naturalWidth > 0), await img.evaluate(i => i.src))
    }
    await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const locator = page.locator('#regions .locator')
    const reference = await locator.locator('img').boundingBox()
    const overlay = await locator.locator('svg').boundingBox()
    for (const axis of ['width','height','x','y']) assert.ok(Math.abs(reference[axis]-overlay[axis])<1)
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

for (const width of [1440, 390, 320]) {
  const options = { viewport: { width, height: width < 450 ? 844 : 900 }, reducedMotion: 'reduce' }
  await check('company overview and wireframe valley at ' + width, async (page, problems) => {
    const heavy = []
    page.on('request', req => { if (/set\.bin|pixels\.json|\.mp4/.test(req.url())) heavy.push(req.url()) })
    await page.goto(url)
    await page.waitForSelector('#landscape.live')
    const lead = await page.locator('.hero .lead').innerText()
    for (const engine of ['Blender', 'Unity', 'Unreal Engine']) assert.ok(lead.includes(engine))
    assert.equal(await page.locator('.tool-row img').count(), 3)
    if (width < 450) {
      const headline = page.locator('.hero h1')
      assert.ok(await headline.evaluate(el => el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) * 2 + 2))
      assert.ok((await page.locator('.hero .lead').boundingBox()).width > .8 * width)
    }
    const screen = page.locator('#landscape canvas')
    assert.ok((await screen.boundingBox()).width >= width - 1)
    for (const [action, view] of [['Next', 'Summit'], ['Next','River bend'], ['Next','Alpine valley'],['Previous','River bend']]) {
      await page.getByRole('button', {name:action + ' view'}).click()
      assert.equal(await page.locator('.views output').textContent(),view)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.getByRole('link',{name:'Our research',exact:true}).click()
    assert.match(page.url(),/#research$/)
    assert.deepEqual(heavy,[])
    assert.deepEqual(problems, [])
  }, options)

  await check('the platform explains all integrations at ' + width, async (page, problems) => {
    await page.goto(url + 'platform.html')
    await page.waitForSelector('#maple.live')
    const bounds = await page.locator('#maple canvas').boundingBox()
    assert.ok(bounds.width > 250 && bounds.height > 180)
    assert.equal(await page.locator('.tracks article').count(),3)
    await page.getByRole('link',{name:'Planned integrations'}).click()
    assert.match(page.url(),/#integrations$/)
    await page.getByRole('link',{name:'See the evidence'}).click()
    assert.match(page.url(),/#evaluation$/)
    assert.ok(await page.getByRole('heading', {name:'How we’ll evaluate the search'}).isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(problems, [])
  }, options)
}

for (const disabled of ['scripts','WebGL']) {
  await check('complete pages and static landscapes without ' + disabled, async (page, problems) => {
    if(disabled === 'WebGL') await page.addInitScript(() => delete window.WebGL2RenderingContext)
    await page.goto(url)
    for (const id of ['landscape','maple']) {
      const root = page.locator('#'+id)
      await root.locator('.fallback').waitFor()
      assert.ok(await root.locator('.fallback').evaluate(img=>img.complete && img.naturalWidth > 0))
      assert.ok(await root.locator('figcaption').isHidden())
      if (disabled === 'WebGL') await page.getByRole('button', {name:'Open navigation'}).click()
      assert.ok(await page.locator('nav a').first().isVisible())
      if (disabled === 'WebGL') await page.keyboard.press('Escape')
      if(id === 'landscape') await page.getByRole('link',{name:'Explore the platform'}).click()
    }
    assert.ok(await page.getByRole('heading',{name:'How we’ll evaluate the search'}).isVisible())
    assert.deepEqual(problems, [])
  }, {javaScriptEnabled:disabled !== 'scripts',viewport:{width:390,height:844}})
}

await check('legacy links point to the right research and interactive comparison', async page=>{
  await page.goto(url+'#labs')
  await page.waitForURL('**/#research')
  assert.ok(await page.locator('#research').isVisible())
  await page.goto(url+'#proof')
  await page.waitForURL('**/garden.html#proof')
  await page.waitForSelector('#proof.on')
})

await check('wireframe controls change actual geometry, orbit and return to the original view', async (page, problems) => {
  await page.goto(url+'platform.html')
  await page.waitForSelector('#maple.live')
  const surface = page.locator('#maple canvas')
  // Clip the focus outline, which only appears during keyboard navigation.
  const image = async() => {
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    const { x,y,width,height } = await surface.boundingBox()
    return shot(page,{x:x+5,y:y+5,width:width-10,height:height-10})
  }
  await page.evaluate(()=>document.fonts.ready)
  const start = await image()
  await surface.press('ArrowRight')
  assert.ok(gap(start,await image()) > 1, 'orbit should change the mesh')
  await surface.press('Home')
  assert.ok(gap(start,await image()) < .3)
  const total = page.locator('#maple output')
  for (const [detail, all, bare] of [['Coarse','15,276','9,036'],['Reduced','46,972','19,516'],['Full','127,194','44,826']]) {
    await page.getByRole('radio',{name:detail}).check()
    assert.equal(await total.innerText(),all + ' triangles')
    await page.locator('.leaves').click()
    assert.equal(await total.innerText(),bare + ' triangles')
    await page.locator('.leaves').click()
  }
  await page.locator('.closer-view').click()
  assert.ok(gap(start,await image()) > 1)
  await page.locator('.reset').click()
  assert.ok(gap(start,await image()) < .3)
  assert.deepEqual(problems, [])
},{reducedMotion:'reduce',viewport:{width:1190,height:860}})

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
            data.some((x, n) => n % 4 === 0 && x < 120) &&
            data.some((x, n) => n % 4 === 0 && x > 220)
          )
        }),
      )
      await panel.locator('summary').click()
      await panel.locator('details[open] p').waitFor({state:'visible'})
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
  const play = test.locator('.playback button')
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
    const effect = source.timing.reductionPercent
    assert.equal(await page.locator('.draw-result').textContent(),
      Math.abs(effect).toFixed(1) + '% ' + (effect>0?'less':'more') + ' time per draw')
    const description = await page.locator('.draw-summary').innerText()
    assert.ok(description.includes(source.timing.medianBefore.toFixed(2)))
    assert.ok(description.includes(source.timing.medianAfter.toFixed(2)))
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
      assert.equal(await movie.locator('.playback output').textContent(), index + 1 + ' / 48')
    }
    await track.press('Home')
    await movie.getByRole('radio',{name:'Between frames'}).check()
    const deltas = data.rows.slice(1).map(p=>p.changeAfter-p.changeBefore)
    assert.equal(await movie.locator('rect.rise').count(), deltas.filter(v=>v>0).length)
    assert.equal(await movie.locator('rect.drop').count(), deltas.filter(v=>v<0).length)
    assert.equal(await movie.locator('.delta-info output').textContent(),'No previous frame')
    await movie.getByRole('button',{name:'Show largest increase'}).click()
    const last = deltas.indexOf(Math.max(...deltas))+1
    const r = data.rows[last]
    assert.equal(await track.inputValue(),String(last+1))
    assert.deepEqual(await movie.locator('.trace dd').allTextContents(),[r.changeBefore.toFixed(4),r.changeAfter.toFixed(4)])
    assert.match(await movie.locator('.delta-info output').textContent(), /47 → 48 +\+0\.0279$/)
    await movie.getByRole('radio',{name:'Per frame'}).check()
    assert.ok(await movie.locator('.delta-info').isHidden())
    assert.equal(await track.inputValue(),String(last+1))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.deepEqual(problems, [])
  },
  { viewport: { width: 390, height: 844 } },
)

await check('the headline opens the largest increase with the movie visible and all spacings usable', async (page,problems)=>{
  await page.goto(url+'method.html')
  const movie=page.locator('#travel')
  if(!await movie.locator('video').evaluate(el=>el.canPlayType('video/mp4'))) return
  await page.getByRole('link',{name:'12 of 47 transitions'}).click()
  await movie.locator('.spacing select').waitFor()
  await page.waitForFunction(()=>{
    const v=document.querySelector('#travel .movie').getBoundingClientRect()
    const b=document.querySelector('#travel .delta-info').getBoundingClientRect()
    return v.y>0 && b.bottom<innerHeight && document.querySelector('#travel .playback input').value==='48'
  })
  const data = await (await page.request.get(url+'data/spacing.json')).json()
  assert.match(await movie.locator('.delta-info output').textContent(),/47 → 48 +\+0\.0279$/)
  for(const {gap,pairs,increases} of data.reports) {
    await movie.locator('.spacing select').selectOption(String(gap))
    assert.equal(await movie.locator('rect.rise').count(),increases)
    assert.equal(await movie.locator('rect.drop').count(),pairs.length-increases)
    assert.equal(await movie.locator('.delta-info button').isVisible(),increases>0)
    const pair=pairs.at(-1)
    assert.deepEqual(await movie.locator('.trace dd').allTextContents(),[pair.original.toFixed(4),pair.revised.toFixed(4)])
  }
  await movie.getByRole('radio',{name:'Per frame'}).check()
  assert.ok(await movie.locator('.spacing').isHidden())
  assert.deepEqual(problems,[])
}, {viewport:{width:390,height:844}})

await check('missing secondary data keeps the report and player usable', async (page) => {
  for (const file of ['motion.json', 'validation.json', 'validation-busy.json', 'boundary.json']) {
    await page.route('**/data/' + file, (r) => r.fulfill({ status: 503 }))
  }
  await page.goto(url + 'method.html#travel')
  await page.locator('#camera.enhanced').waitFor()
  assert.ok(await page.locator('#validation .findings h3').first().isVisible())
  assert.ok(await page.locator('.errors').isHidden())
  assert.ok(await page.locator('.workload').isHidden())
  assert.ok(await page.locator('.trace').isHidden())
  assert.ok(await page.locator('#travel video').isVisible())
  assert.ok(await page.locator('.contribution').isHidden())
  assert.deepEqual(await page.locator('.matrix td').allTextContents(), ['4.1418','4.0149','4.0015','3.8752'])
})

await check('all thirteen positions and both seeds match the lossless diagnostic at phone width', async (page, problems) => {
  await page.goto(url + 'method.html#coverage')
  const report = await (await page.request.get(url + 'data/boundary.json')).json()
  const matrix = page.locator('.matrix')
  const seed = matrix.locator('select.seed')
  const position = matrix.locator('select.location')
  await seed.waitFor()
  const arms = ['original','skipGlowOnly','fadeOnly','both']
  const average = xs => xs.reduce((s,x)=>s+x,0)/xs.length
  for (const target of ['0','1','mean']) {
    await seed.selectOption(target)
    for (const row of [...report.rows, null]) {
      await position.selectOption(row ? String(row.signedCm) : 'all')
      const rows = row ? [row] : report.rows
      const scores = arms.map(arm => average(rows.map(r => target === 'mean' ? average(r.errors[arm]) : r.errors[arm][+target])))
      assert.deepEqual(await matrix.locator('td').allTextContents(), scores.map(x=>x.toFixed(4)))
      const [original,off,fade,both] = scores
      assert.deepEqual(await matrix.locator('.effects b').allTextContents(), [original-fade,off-both,original-off,fade-both].map(v=>v.toFixed(4)))
      assert.equal(await matrix.locator('.tie').isVisible(), original===fade)
      assert.equal(await matrix.locator('.best').count(), scores.filter(v=>v===Math.min(...scores)).length)
    }
  }
  const inputs = page.locator('.gain-bars input')
  await inputs.first().check()
  assert.equal(await position.inputValue(), '-8.1')
  await inputs.first().press('ArrowRight')
  assert.equal(await position.inputValue(), '-6.9')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(problems, [])
}, { viewport: {width:320,height:710}, hasTouch:true, reducedMotion:'reduce' })

await check('rapid model changes release the outgoing image and respect reduced motion', async (page,problems) => {
  await page.goto(url+'platform.html')
  await page.locator('#maple.live').waitFor()
  const root = page.locator('#maple')
  const test = () => root.evaluate(el=>{
    for (const i of [0,1,2]) el.querySelector('input[value="' + i + '"]').click()
    return el.querySelectorAll('canvas.outgoing').length
  })
  assert.equal(await test(),1)
  await root.locator('.outgoing').waitFor({ state: 'detached' })
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await test(),0)
  assert.deepEqual(problems,[])
})

for (const width of [1440, 320]) {
  const options = {viewport:{width, height:850},reducedMotion:'reduce'}
  await check('Unity controls show aligned capture pixels at '+width, async (page,problems) => {
    await page.goto(url+'wind.html')
    const scope=page.locator('#inspector')
    const result=scope.locator('output')
    const camera=page.locator('#camera')
    const distance=scope.locator('.distance')
    await camera.waitFor()
    const showAt = async (m,word) => {
      await page.waitForFunction(([d,v])=>document.querySelector('#inspector .distance').textContent===d && document.querySelector('#inspector output').textContent.includes(v),[m,word],{timeout:5000})
    }
    await showAt('28.4 m','5.90%')
    assert.equal(await scope.locator('.bars i').count(),67)
    assert.equal(await scope.locator('.bars .fail').count(),49)
    const over=await scope.locator('canvas').evaluate(c=>{
      const a=c.getContext('2d').getImageData(0,0,960,540).data
      let n=0
      for(let i=0;i<a.length;i+=4) if (a[i]===102 && a[i+1]===238 && a[i+2]===255) n++
      return n
    })
    assert.equal(over,30568)
    for(const word of ['Original','Edited','Differences']){
      await scope.getByText(word,{exact:true}).click()
      const value=await scope.locator('canvas').getAttribute('aria-label')
      assert.ok(value.includes(word))
    }
    await camera.press('Home')
    await showAt('14.0 m','Exact match')
    await camera.press('End')
    await showAt('36.0 m','Exact match')
    await scope.getByText('Short fade',{exact:true}).click()
    assert.equal(await scope.locator('.fail').count(),33)
    await scope.locator('[data-jump=worst]').click()
    await showAt('25.3 m','Fails')
    assert.equal(await page.locator('#strip').getAttribute('href'),'./data/wind/sweep/005.png')
    await scope.getByText('Reuse vertices',{exact:true}).click()
    assert.equal(await scope.locator('.fail').count(),0)
    assert.match(await result.innerText(),/Exact match/)
    await camera.evaluate(s=>{
      for(const i of [6,65,20,63,36,35]) {s.value=i;s.dispatchEvent(new Event('input'))}
    })
    await showAt('28.4 m','Exact match')
    assert.equal(await distance.innerText(),'28.4 m')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(problems,[])
  },options)
  await check('subsets and credits stay readable at '+width,async (page,problems)=>{
    await page.goto(url+'method.html#sampling')
    const slider=page.locator('#views-count')
    await slider.waitFor()
    assert.match(await page.locator('#reversals').innerText(),/131 of 286/)
    await slider.press('Home')
    assert.match(await page.locator('#reversals').innerText(),/7 of 13/)
    await slider.press('End')
    assert.match(await page.locator('#reversals').innerText(),/All 13/)
    await page.getByRole('link',{name:'Credits and licenses'}).click()
    const notices=page.locator('details[data-notice]')
    assert.equal(await notices.count(),11)
    await page.waitForFunction(()=>[...document.querySelectorAll('details[data-notice] pre')].every(p=>p.textContent.length>400))
    for (const detail of await notices.all()){
      await detail.locator('summary').click()
      assert.ok(await detail.locator('pre').isVisible())
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(problems,[])
  },options)
}

await check('Unity evidence remains accessible without scripts',async(page,problems)=>{
  await page.goto(url+'wind.html')
  assert.ok(await page.locator('#inspector img').isVisible())
  assert.ok(await page.locator('#camera').isHidden())
  assert.ok(await page.locator('#decision table').isVisible())
  assert.ok(await page.locator('#strip').isVisible())
  assert.deepEqual(problems,[])
},{javaScriptEnabled:false,viewport:{width:320,height:710}})

await check('a missing image never relabels the displayed capture',async page=>{
  await page.route('**/wind/sweep/000.png',route=>route.abort())
  await page.goto(url+'wind.html')
  await page.locator('#camera').waitFor()
  await page.locator('#camera').press('Home')
  await page.locator('.fallback-note:not(:empty)').waitFor()
  assert.equal(await page.locator('#camera').inputValue(),'35')
  assert.equal(await page.locator('#inspector .distance').innerText(),'28.4 m')
  await page.locator('#camera').press('End')
  await page.locator('.fallback-note:empty').waitFor({state:'attached'})
  assert.equal(await page.locator('#inspector .distance').innerText(),'36.0 m')
})

await browser.close()
await server?.close()
process.exit(results.every(Boolean) ? 0 : 1)
