// Recreate the static and editorial illustrations from the same geometry as the live viewers.
// Start Vite, then node tools/terrain.mjs http://127.0.0.1:5173/ public/terrain
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [url, out] = process.argv.slice(2)
if (!url || !out) throw new Error('Provide a local Vite URL and output folder.')
mkdirSync(out, { recursive: true })
const app = await chromium.launch({
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
})
try {
  const p = await app.newPage()
  await p.route('**/plates.html', (route) =>
    route.fulfill({ body: '<canvas></canvas>', contentType: 'text/html' }),
  )
  await p.goto(new URL('plates.html', url).href)
  const shots = [
    { name: 'valley', scene: 'basin', w: 2184, h: 1092 },
    { name: 'river', scene: 'basin', w: 930, h: 730 },
    { name: 'maple', w: 1460, h: 1200 },
    {
      name: 'leaves',
      w: 1080,
      h: 720,
      pose: { focus: [-1.54, 2.39, 0.39], distance: 4.8, yaw: -0.83, tilt: -0.13, fov: 30 },
    },
    {
      name: 'branches',
      w: 1080,
      h: 720,
      part: 'wood',
      pose: { focus: [0, 2.25, 0.21], distance: 6.87, yaw: -0.07, tilt: 0.19, fov: 28 },
    },
    {
      name: 'banks',
      scene: 'basin',
      w: 1080,
      h: 720,
      pose: { center: 0.54, focus: [0.46, 1.61, 4.8], tilt: 0.26, yaw: -0.45, distance: 11.21, fov: 38 },
    },
  ]
  for (const shot of shots) {
    const [image, count] = await p.evaluate(async (shot) => {
      const { renderer } = await import('/src/terrain/renderer.ts')
      const { mapleView, valleyView } = await import('/src/terrain/views.ts')
      const canvas = document.querySelector('canvas')
      const screen = renderer(canvas, true)
      const { w, h, pose, scene } = shot
      const model =
        scene === 'basin'
          ? (await import('/src/terrain/basin.ts')).basin()
          : (await import('/src/terrain/grove.ts')).grove(2, shot.part)
      screen.fit(w / 1.65, h / 1.65, 1.65)
      screen.load(model)
      const base = scene === 'basin' ? valleyView(0, shot.name === 'river') : mapleView(w / h)
      screen.draw({ ...base, ...pose })
      return [canvas.toDataURL('image/webp', 0.91).split(',')[1], model.triangles]
    }, shot)
    const data = Buffer.from(image, 'base64')
    writeFileSync(join(out, shot.name + '.webp'), data)
    console.log(shot.name, count + ' triangles', Math.round(data.length / 1024) + ' KiB')
  }
} finally {
  await app.close()
}
