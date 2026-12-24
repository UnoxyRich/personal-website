import { score, clamp } from '../timeline.ts'
import type { Theatre } from './theatre.ts'
import { loadView, type GalleryView } from './view.ts'
import './collection.css'

const names = [
  'A paper lamp',
  'Lanterns in the maple',
  'A second flame',
  'The lit lattice',
  'The upper hall',
  'Lanterns on the water',
  'Twin crests',
  'The blue ravine',
  'Moon on moss',
]
const number = (index: number) => String(index + 1).padStart(2, '0')
const initial = score(0)

export async function openCollection(dialog: HTMLDialogElement, main: Theatre, reduced: () => boolean) {
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  const stage = get('.gallery-stage')
  const title = get('#scenes-title')
  const grid = get('.scene-list')
  const single = get('.scene-take')
  const view = get('.scene-view')
  const status = get('.scene-status')
  const all = get('#all-scenes')
  const mesh = get('#view-mesh')
  const gate = new AbortController()
  const { signal } = gate
  const session = main.gallery(stage)
  const { renderer } = session
  const loaded = new Map<number, GalleryView>()
  const buttons: HTMLButtonElement[] = []
  let n = -1,
    hover = -1,
    tick = 0,
    x = 0,
    y = 0,
    goalX = 0,
    goalY = 0,
    wire = false,
    down = false,
    originX = 0,
    originY = 0
  let ratio = 1
  const on = (el: HTMLElement, event: string, fn: (e: Event) => void) =>
    el.addEventListener(event, fn, { signal })
  function schedule() {
    if (!tick && !signal.aborted) tick = requestAnimationFrame(draw)
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = stage
    if (!w || !h) return
    ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt((main.budget.low ? 921600 : 3000000) / (w * h)))
    renderer.setSize(Math.floor(w * ratio), Math.floor(h * ratio), false)
    schedule()
  }
  function select(index: number, focus = true) {
    const prev = n
    loaded.get(prev)?.blur()
    n = index
    x = y = goalX = goalY = 0
    hover = -1
    down = wire = false
    mesh.setAttribute('aria-pressed', 'false')
    mesh.textContent = 'Wireframe'
    grid.hidden = n >= 0
    single.hidden = n < 0
    dialog.classList.toggle('viewing', n >= 0)
    const small = document.createElement('small')
    small.textContent = n < 0 ? '09 scenes' : number(n) + ' / 09'
    title.replaceChildren(n < 0 ? 'Kōyō' : names[n], small)
    if (n >= 0) {
      const entry = loaded.get(n)
      if (entry)
        entry
          .focus()
          .then(schedule)
          .catch(() => {
            if (!signal.aborted && n === index) status.textContent = 'Using compact textures'
          })
      const range = entry ? [entry.before, entry.after] : [40928, 9864]
      get('.view-stats').textContent =
        (entry ? 'Foreground' : 'Lantern') +
        '  ·  ' +
        range.map((x) => x.toLocaleString('en-US')).join(' → ') +
        ' triangles'
      view.style.setProperty('--ratio', String(n === 2 ? 4272 / 2880 : loaded.get(n)?.angle || 1.5))
      view.setAttribute('aria-label', names[n] + '. Drag to move the camera.')
      if (focus) all.focus({ preventScroll: true })
    } else if (prev >= 0) buttons[prev].focus({ preventScroll: true })
    schedule()
  }
  function step(d: number) {
    if (n < 0) return
    for (let i = 1; i <= 9; i++) {
      const target = (n + d * i + 9) % 9
      if (target === 2 || loaded.has(target)) {
        select(target, false)
        return
      }
    }
  }
  function draw(now: number) {
    tick = 0
    if (!dialog.open || signal.aborted) return
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    x += (goalX - x) * (reduced() ? 1 : 0.12)
    y += (goalY - y) * (reduced() ? 1 : 0.12)
    const moving = Math.abs(x - goalX) + Math.abs(y - goalY) > 0.0008
    renderer.setScissor(0, 0, w, h)
    renderer.setClearColor(0x090b0e)
    renderer.clear()
    const tiles = n >= 0 ? [n] : buttons.map((_, i) => i)
    for (const i of tiles) {
      const item = loaded.get(i)
      if (i !== 2 && !item) continue
      const rect = (n >= 0 ? view : buttons[i]).getBoundingClientRect()
      const rw = Math.round(rect.width * ratio),
        rh = Math.round(rect.height * ratio)
      if (!rw || !rh) continue
      const left = Math.round(rect.left * ratio),
        bottom = h - Math.round(rect.bottom * ratio)
      const aspect = item?.angle ?? 4272 / 2880
      const tw = Math.max(rw, rh * aspect),
        th = tw / aspect
      renderer.setScissor(left, bottom, rw, rh)
      const cropX = [0.29, 0.5, 0.692, 0.52, 0.52, 0.52, 0.105, 0.52, 0.6][i]
      const cropY = [0.5, 0.5, 0.5, 0.4, 0.5, 0.21, 0.5, 0.5, 0.5][i]
      renderer.setViewport(left + (rw - tw) * cropX, bottom + (rh - th) * cropY, tw, th)
      const sway = reduced() ? 0 : Math.sin(now * 0.00052 + i) * 0.19
      const active = i === n || i === hover
      const ax = active ? x + sway : sway,
        ay = active ? y : 0
      if (item) {
        item.move(ax, ay, wire)
        renderer.render(item.group, item.camera)
      } else session.original(initial, ax, ay, wire)
    }
    if (moving || (!reduced() && (n >= 0 || hover !== -1))) schedule()
  }
  grid.replaceChildren()
  names.forEach((name, i) => {
    const button = document.createElement('button')
    button.className = 'scene-choice'
    button.disabled = i !== 2
    const label = document.createElement('span')
    const id = document.createElement('small')
    id.textContent = number(i)
    label.append(id, name)
    button.append(label)
    grid.append(button)
    buttons.push(button)
    on(button, 'click', () => select(i))
    on(button, 'pointermove', (e) => {
      if (reduced() || button.disabled) return
      const b = button.getBoundingClientRect()
      hover = i
      goalX = (2 * ((e as PointerEvent).clientX - b.left)) / b.width - 1
      goalY = 1 - (2 * ((e as PointerEvent).clientY - b.top)) / b.height
      schedule()
    })
    on(button, 'pointerleave', () => {
      hover = -1
      goalX = goalY = 0
      schedule()
    })
  })
  on(all, 'click', () => select(-1))
  on(get('#view-prev'), 'click', () => step(-1))
  on(get('#view-next'), 'click', () => step(1))
  on(mesh, 'click', () => {
    wire = !wire
    mesh.textContent = wire ? 'Render' : 'Wireframe'
    mesh.setAttribute('aria-pressed', String(wire))
    schedule()
  })
  view.addEventListener(
    'pointerdown',
    (e) => {
      view.setPointerCapture(e.pointerId)
      down = true
      originX = e.clientX + (goalX * view.clientWidth) / 2
      originY = e.clientY - (goalY * view.clientHeight) / 2
    },
    { signal },
  )
  view.addEventListener(
    'pointermove',
    (e) => {
      if (down) {
        goalX = clamp(0.5 + (originX - e.clientX) / view.clientWidth) * 2 - 1
        goalY = clamp(0.5 + (e.clientY - originY) / view.clientHeight) * 2 - 1
      } else if (!reduced() && e.pointerType === 'mouse') {
        goalX = (e.clientX / innerWidth) * 1.4 - 0.7
        goalY = 0.7 - (e.clientY / innerHeight) * 1.4
      }
      schedule()
    },
    { signal },
  )
  on(view, 'lostpointercapture', () => (down = false))
  dialog.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
      if (/^[1-9]$/.test(e.key)) {
        const which = Number(e.key) - 1
        if (!buttons[which].disabled) select(which)
      }
    },
    { signal },
  )
  dialog.addEventListener(
    'cancel',
    (e) => {
      if (n >= 0) {
        e.preventDefault()
        select(-1)
      }
    },
    { signal },
  )
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  dialog.addEventListener(
    'close',
    () => {
      gate.abort()
      cancelAnimationFrame(tick)
      observer.disconnect()
      session.release()
      for (const v of loaded.values()) v.dispose()
      grid.replaceChildren()
    },
    { once: true },
  )
  select(-1, false)
  resize()
  let failures = 0
  const queue = buttons.map((_, i) => i).filter((i) => i !== 2)
  const worker = async () => {
    while (queue.length && !signal.aborted) {
      const i = queue.shift()!
      try {
        const entry = await loadView(number(i))
        if (signal.aborted) {
          entry.dispose()
          return
        }
        loaded.set(i, entry)
        buttons[i].disabled = false
        schedule()
      } catch (error) {
        console.error(error)
        failures++
      }
      if (!signal.aborted) status.textContent = 'Loading geometry · ' + (1 + loaded.size) + ' / 9'
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (!signal.aborted)
    status.textContent = failures ? 'Some scenes are unavailable. Close and reopen to retry.' : ''
}
