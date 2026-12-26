// Take the still pictures the site needs from its own renderer, and measure how close the
// live version is to the original render.
//
//   npm run dev -- --port 5273
//   node tools/stills.mjs http://127.0.0.1:5273/ <output dir>
import { chromium } from 'playwright-core'
import { gardenURL } from './garden-url.mjs'
import { mkdirSync } from 'node:fs'

const [url, out] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
async function shoot(name, width, height, density, set) {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: density, reducedMotion: name === 'seat' ? 'reduce' : 'no-preference' })).newPage()
  await page.goto(await gardenURL(page, url))
  await page.waitForFunction(() => window.ready && stage.learned, null, { timeout: 90000 })
  await page.addStyleTag({ content: 'header,.words,#labels,#meter,#compare,#curtain{display:none!important}' })
  await page.waitForTimeout(1200)
  if (name === 'seat') {
    // Both halves must share the exact same wind, grain and water phase.
    await page.evaluate(() => {
      debug.t = 7.5
      stage.still = 1
      stage.time = 0
      stage.use(2)
      stage.resize(innerWidth, innerHeight, devicePixelRatio)
    })
  }
  for (const [suffix, script] of set) {
    await page.evaluate(script)
    await page.waitForTimeout(1400)
    await page.screenshot({ path: `${out}/${name}${suffix}.png` })
  }
  await page.context().close()
}
await shoot('share', 1200, 630, 2, [['', 'debug.t = 0.01']])
await shoot('outside', 1600, 900, 2, [['', 'debug.t = 1.4']])
// Leaves held still, no vignette, so only the pictures themselves are compared.
const plain = 'scrim: [0, 0, 0, 0], vignette: 0'
await shoot('seat', 1424, 960, 2, [
  ['-original', `debug.over = { split: 1, ${plain} }`],
  ['-live', `debug.over = { split: -1, ${plain} }`],
])
await browser.close()
