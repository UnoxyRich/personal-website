// Keep the outgoing frame until the new one has painted. All new scene rendering
// and input stay live underneath. At most one short-lived buffer per viewport.
export function crossfade(view: HTMLElement) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  let prior: HTMLCanvasElement | undefined
  function clear() {
    prior?.remove()
    prior = undefined
  }
  function capture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    clear()
    if (calm.matches || !view.clientWidth || !width || !height) return
    const buffer = document.createElement('canvas')
    buffer.width = width
    buffer.height = height
    buffer.className = 'outgoing'
    buffer.setAttribute('aria-hidden', 'true')
    const ctx = buffer.getContext('2d', { alpha: false })
    if (!ctx) return
    paint(ctx)
    prior = buffer
  }
  function reveal() {
    const layer = prior
    if (!layer) return
    view.append(layer)
    const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 290,
      easing: 'cubic-bezier(.32,0,.18,1)',
      fill: 'forwards',
    })
    fade.onfinish = fade.oncancel = () => {
      layer.remove()
      if (prior === layer) prior = undefined
    }
  }
  return { clear, capture, reveal }
}
