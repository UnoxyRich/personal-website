import { start, studio, type Pose } from './optics/studio.ts'

const figure = document.querySelector<HTMLElement>('#sculpture')!
const canvas = figure.querySelector('canvas')!
const controls = figure.querySelector('figcaption')!
const slider = figure.querySelector('input')!
const assemble = figure.querySelector<HTMLButtonElement>('.assembly')!
const reset = figure.querySelector<HTMLButtonElement>('.reset')!
const hint = figure.querySelector<HTMLElement>('.rotate')!
const poster = figure.querySelector('img')!

function ready(available: boolean) {
  controls.hidden = hint.hidden = !available
  poster.hidden = available
  canvas.style.visibility = available ? 'visible' : 'hidden'
  canvas.tabIndex = available ? 0 : -1
}

function interactive() {
  const lens = studio(canvas)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const state: Pose = { ...start, amount: calm.matches ? 1 : 0.45 }
  let target = 1,
    frame = 0,
    live = true,
    last = 0
  let rotating: { id: number; x: number; y: number; yaw: number; tilt: number } | null = null
  const updateUI = () => {
    const label = target ? 'Assemble' : 'Explode'
    assemble.querySelector('span')!.textContent = label
    assemble.setAttribute('aria-label', label + ' lens')
    assemble.classList.toggle('exploded', target === 1)
    slider.setAttribute('aria-valuetext', slider.value + '% shaded')
    slider.style.setProperty('--amount', slider.value + '%')
    state.shade = slider.valueAsNumber / 100
  }
  function paint(now: number) {
    frame = 0
    if (!live || !canvas.width || !canvas.height) return
    if (Math.abs(target - state.amount) < 0.001 || calm.matches) state.amount = target
    else {
      const dt = Math.min(60, now - last)
      state.amount += (target - state.amount) * (1 - Math.exp(-dt / 122))
      last = now
      frame = requestAnimationFrame(paint)
    }
    lens.position(state)
    lens.draw()
    figure.style.setProperty('--spread', state.amount.toFixed(3))
  }
  function schedule() {
    if (!frame && live) {
      last = performance.now()
      frame = requestAnimationFrame(paint)
    }
  }
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || !live) return
    lens.fit(w, h, Math.min(devicePixelRatio, 2, 1640 / w))
    schedule()
  }
  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  slider.addEventListener('input', () => {
    updateUI()
    schedule()
  })
  assemble.addEventListener('click', () => {
    target = 1 - target
    updateUI()
    schedule()
  })
  function restore() {
    state.yaw = start.yaw
    state.tilt = start.tilt
    target = 1
    slider.value = '100'
    updateUI()
    schedule()
  }
  reset.addEventListener('click', restore)
  const rotate = (yaw: number, tilt: number) => {
    state.yaw = Math.max(-1.56, Math.min(1.56, yaw))
    state.tilt = Math.max(-1.04, Math.min(1.04, tilt))
    schedule()
  }
  canvas.addEventListener('keydown', (event) => {
    const key = event.key
    if (key === 'Home') restore()
    else if (key === 'ArrowLeft') rotate(state.yaw - 0.13, state.tilt)
    else if (key === 'ArrowRight') rotate(state.yaw + 0.13, state.tilt)
    else if (key === 'ArrowUp') rotate(state.yaw, state.tilt + 0.11)
    else if (key === 'ArrowDown') rotate(state.yaw, state.tilt - 0.11)
    else return
    event.preventDefault()
  })
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !event.isPrimary || rotating) return
    rotating = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: state.yaw, tilt: state.tilt }
    canvas.setPointerCapture(event.pointerId)
    canvas.classList.add('turning')
  })
  canvas.addEventListener('pointermove', (event) => {
    if (!rotating || rotating.id !== event.pointerId) return
    rotate(
      rotating.yaw + ((event.clientX - rotating.x) * 4) / canvas.clientWidth,
      rotating.tilt + ((rotating.y - event.clientY) * 2) / canvas.clientHeight,
    )
  })
  canvas.addEventListener('lostpointercapture', () => {
    rotating = null
    canvas.classList.remove('turning')
  })
  calm.addEventListener('change', schedule)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    live = false
    ready(false)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    live = true
    fit()
    ready(true)
  })
  updateUI()
  fit()
  ready(true)
}

ready(false)
if ('WebGL2RenderingContext' in window) {
  try {
    interactive()
  } catch {
    ready(false)
  }
}
