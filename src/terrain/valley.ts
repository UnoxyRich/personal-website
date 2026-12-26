import { display } from './display.ts'
import type { Model } from './mesh.ts'
import { valleyViews, valleyView } from './views.ts'

function landscape(root: HTMLElement) {
  const label = root.querySelector<HTMLElement>('output')!
  const small = matchMedia('(max-width: 50rem)')
  let selected = 0,
    angle = 0,
    tilt = 0
  function reset() {
    angle = tilt = 0
  }
  const screen = display(
    root,
    () => {
      const pose = valleyView(selected, small.matches)
      return { ...pose, yaw: pose.yaw + angle, tilt: pose.tilt + tilt }
    },
    (x, y) => {
      angle = Math.max(-0.29, Math.min(0.29, angle - x * 1.45))
      tilt = Math.max(-0.106, Math.min(0.096, tilt + y * 0.43))
    },
    reset,
  )
  function step(dir: number) {
    selected = (selected + dir + valleyViews.length) % valleyViews.length
    reset()
    label.textContent = valleyViews[selected].name
    screen.update(true)
  }
  root.querySelector('.back')!.addEventListener('click', () => step(-1))
  root.querySelector('.forward')!.addEventListener('click', () => step(1))
  small.addEventListener('change', () => screen.update())
  const worker = new Worker(new URL('./basin.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<Model>) => {
    worker.terminate()
    screen.load(data)
  }
  worker.onerror = () => worker.terminate()
}
if ('Worker' in window && 'WebGL2RenderingContext' in window) {
  try {
    landscape(document.querySelector('#landscape')!)
  } catch {
    /* The wired panorama is already present in the HTML. */
  }
}
