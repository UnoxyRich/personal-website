import { crossfade } from '../crossfade.ts'
import { renderer, type Pose } from './renderer.ts'
import { blend, type Model } from './mesh.ts'

// Draw only when a pose, the model or the viewport changes. The static render
// stays on screen until the first successful frame, and on loss of WebGL.
export function display(
  root: HTMLElement,
  getPose: (aspect: number) => Pose,
  drag: (dx: number, dy: number) => void,
  reset: () => void,
) {
  const canvas = root.querySelector('canvas')!
  const panel = root.querySelector<HTMLElement>('figcaption')!
  const poster = root.querySelector('picture,img') as HTMLElement
  const transition = crossfade(canvas.parentElement!)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let scene = renderer(canvas)
  let frame = 0,
    ready = false,
    active = true,
    wasResized = true
  let current: Pose | undefined,
    from: Pose | undefined,
    start = 0,
    model: Model | undefined
  let cursor: { id: number; x: number; y: number } | null = null
  function show(live: boolean) {
    ready = live
    root.classList.toggle('live', live)
    panel.hidden = !live
    if (live && !calm.matches) {
      const enter = { duration: 380, easing: 'ease-in-out' }
      const handoff = canvas.animate([{ opacity: 0 }, { opacity: 1 }], enter)
      panel.animate([{ opacity: 0 }, { opacity: 1 }], enter)
      handoff.onfinish = () => {
        poster.hidden = ready
      }
    } else {
      transition.clear()
      poster.hidden = live
    }
    canvas.tabIndex = live ? 0 : -1
    canvas.setAttribute('aria-hidden', String(!live))
  }
  function draw(time: number) {
    frame = 0
    if (!model || !active) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w === 0 || h === 0) return
    if (wasResized) {
      // Modest supersampling keeps oblique wires continuous on low-DPI screens.
      const dpr = Math.min(Math.max(devicePixelRatio, 1.65), 2.35, 2990 / w, 2000 / h)
      scene.fit(w, h, dpr)
      wasResized = false
    }
    const end = getPose(w / h)
    current = end
    if (from && !calm.matches && time - start < 760) {
      const u = Math.max(0, (time - start) / 760)
      const t = u * u * (3 - 2 * u)
      const lerp = (a: number, b: number) => a + (b - a) * t
      current = {
        yaw: lerp(from.yaw, end.yaw),
        tilt: lerp(from.tilt, end.tilt),
        distance: lerp(from.distance, end.distance),
        fov: lerp(from.fov, end.fov),
        focus: blend(from.focus, end.focus, t),
        center: lerp(from.center ?? 0.5, end.center ?? 0.5),
      }
      frame = requestAnimationFrame(draw)
    } else from = undefined
    scene.draw(current)
    if (!ready) show(true)
  }
  function update(animate = false) {
    if (!active) return
    from = animate ? current : undefined
    start = performance.now()
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function load(next: Model) {
    model = next
    if (!active) return
    if (ready && current) {
      const pose = current
      transition.capture(canvas.width, canvas.height, (ctx) => {
        // The WebGL back buffer may have been released after the last frame.
        scene.draw(pose)
        ctx.drawImage(canvas, 0, 0)
      })
    }
    scene.load(next)
    update()
    transition.reveal()
  }
  const resize = new ResizeObserver(() => {
    wasResized = true
    update()
  })
  resize.observe(canvas)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    active = false
    cursor = null
    show(false)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (!model) return
    scene = renderer(canvas)
    active = wasResized = true
    load(model)
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !ready) return
    transition.clear()
    cursor = { id: e.pointerId, x: e.clientX, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!cursor || e.pointerId !== cursor.id) return
    const x = (e.clientX - cursor.x) / canvas.clientWidth,
      y = (e.clientY - cursor.y) / canvas.clientHeight
    cursor.x = e.clientX
    cursor.y = e.clientY
    drag(x, y)
    update()
  })
  canvas.addEventListener('lostpointercapture', () => (cursor = null))
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Home') {
      reset()
      update(true)
    } else if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      drag(
        e.key === 'ArrowRight' ? 0.04 : e.key === 'ArrowLeft' ? -0.04 : 0,
        e.key === 'ArrowDown' ? 0.06 : e.key === 'ArrowUp' ? -0.06 : 0,
      )
      update()
    } else return
    e.preventDefault()
  })
  return { load, update }
}
