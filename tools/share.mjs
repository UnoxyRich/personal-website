// Capture link previews from the running production pages at social-card size.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [base, out] = process.argv.slice(2)
if (!base || !out) throw new Error('Provide the local website URL and output folder.')
mkdirSync(out, { recursive: true })
const app = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const p = await app.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  for (const [file, name] of [
    ['index', 'summit'],
    ['platform', 'platform'],
  ]) {
    await p.goto(new URL(file + '.html', base).href)
    await p.locator('.viewer.live').waitFor()
    await p.addStyleTag({
      content: `
      body{height:630px;overflow:hidden}
      header{position:absolute;top:0;left:0;height:137px}
      header nav,.actions,.viewer figcaption,main > :not(:first-child),footer{display:none !important}
      .brand{font-size:27px;gap:13px}
      .brand svg{width:41px}
      .hero,.opening{height:630px;padding-block:0;min-height:0;}
      .hero .main-copy,.opening .main-copy{padding-block:86px 0}
      .hero .main-copy h1, .opening h1{font-size:78px}
      .hero .main-copy .lead,.opening .main-copy .lead{max-width:480px;font-size:22px;margin-top:32px;}
      #maple {width:695px; margin-left:-9px}
      #landscape .viewport::after {background:linear-gradient(90deg,#000 12%,#000e 30%,#000a 44%,transparent 60%)}
    `,
    })
    await p.evaluate(async () => {
      await document.fonts.ready
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))),
      )
    })
    await p.screenshot({ path: join(out, name + '.jpg'), quality: 95 })
  }
} finally {
  await app.close()
}
