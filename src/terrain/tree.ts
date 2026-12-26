import { display } from './display.ts'
import { grove } from './grove.ts'
import { treePose, mapleView } from './views.ts'

function maple(root: HTMLElement) {
  const detail = root.querySelectorAll<HTMLInputElement>('input[name=detail]')
  const leaves = root.querySelector<HTMLButtonElement>('.leaves')!
  const closer = root.querySelector<HTMLButtonElement>('.closer-view')!
  const restore = root.querySelector<HTMLButtonElement>('.reset')!
  const total = root.querySelector<HTMLOutputElement>('output')!
  let yaw = treePose.yaw,
    tilt = treePose.tilt,
    zoom = 0,
    detailLevel = 2,
    foliage = true
  const screen = display(
    root,
    (aspect) => mapleView(aspect, yaw, tilt, zoom),
    (x, y) => {
      yaw -= x * 4.8
      tilt = Math.max(-0.36, Math.min(0.86, tilt + y * 1.9))
    },
    reset,
  )
  function refresh() {
    const model = grove(detailLevel, foliage ? 'all' : 'structure')
    screen.load(model)
    total.textContent = model.triangles.toLocaleString('en-US') + ' triangles'
    leaves.setAttribute('aria-pressed', String(foliage))
  }
  function reset() {
    yaw = treePose.yaw
    tilt = treePose.tilt
    zoom = 0
    closer.setAttribute('aria-pressed', 'false')
    foliage = true
    detailLevel = 2
    for (const d of detail) d.checked = d.value === '2'
    refresh()
  }
  for (const d of detail)
    d.addEventListener('change', () => {
      detailLevel = Number(d.value)
      refresh()
    })
  leaves.addEventListener('click', () => {
    foliage = !foliage
    refresh()
  })
  closer.addEventListener('click', () => {
    zoom = 1 - zoom
    closer.setAttribute('aria-pressed', String(Boolean(zoom)))
    screen.update(true)
  })
  restore.addEventListener('click', reset)
  reset()
}
if ('WebGL2RenderingContext' in window) {
  try {
    maple(document.querySelector('#maple')!)
  } catch {
    /* Keep the pre-rendered maple if the GPU is unavailable. */
  }
}
