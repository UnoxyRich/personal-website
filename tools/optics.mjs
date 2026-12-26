// Recreate the lens illustrations and the three controlled geometry samples.
// Start Vite, then node tools/optics.mjs http://localhost:5173/ public/optics
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [url, out] = process.argv.slice(2)
if (!url || !out) throw new Error('Supply the local Vite URL and output directory.')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
try {
  const page = await browser.newPage()
  await page.route('**/studio.html', (r) => r.fulfill({ body: '<body></body>', contentType: 'text/html' }))
  await page.goto(new URL('studio.html', url).href)
  const report = []
  for (const options of [
    { name: 'assembly', size: [1470, 1134] },
    { name: 'iris', size: [880, 492], parts: ['Iris'], yaw: -0.55, tilt: -0.68, fov: 9.9, shade: 0.62 },
    { name: 'mesh', size: [880, 492], parts: ['Face', 'Mount'], yaw: -1.04, tilt: 0.39, fov: 13.35, shade: 0.44 },
    {
      name: 'coating',
      size: [880, 492],
      parts: ['Objective', 'Flint rim', 'Flint glass'],
      yaw: 0.8,
      tilt: 0.58,
      amount: 0.62,
      fov: 11.25,
    },
    ...[120, 36, 12].map((sides) => ({
      name: 'sample-' + sides,
      size: [1400, 1050],
      sides,
      yaw: -0.64,
      tilt: 0.47,
      amount: 0,
      fov: 13.3,
    })),
  ]) {
    const [webp, triangles] = await page.evaluate(async (o) => {
      const { studio, start } = await import('/src/optics/studio.ts')
      const canvas = document.createElement('canvas')
      const lens = studio(canvas, o.sides, true)
      lens.fit(...o.size, 1)
      lens.position({ ...start, ...o })
      if (o.parts) {
        let z = 0,
          count = 0
        for (const child of lens.root.children) {
          child.visible = o.parts.includes(child.name)
          if (child.visible && child.name !== 'Flint glass') {
            z += child.position.z
            count++
          }
        }
        lens.root.position.set(0, 0, 0)
        for (const child of lens.root.children) child.position.z -= z / count
      }
      if (o.fov) {
        lens.camera.fov = o.fov
        lens.camera.updateProjectionMatrix()
      }
      lens.draw()
      const result = [canvas.toDataURL('image/webp', 0.945), lens.renderer.info.render.triangles]
      lens.renderer.dispose()
      lens.renderer.forceContextLoss()
      return result
    }, options)
    if (!webp.startsWith('data:image/webp;base64,') || !triangles) throw new Error('Could not render ' + options.name)
    writeFileSync(join(out, options.name + '.webp'), Buffer.from(webp.split(',')[1], 'base64'))
    if (options.sides) report.push({ sides: options.sides, triangles, width: options.size[0], height: options.size[1] })
  }
  writeFileSync(join(out, 'samples.json'), JSON.stringify(report, null, 2) + '\n')
  console.table(report)
} finally {
  await browser.close()
}
