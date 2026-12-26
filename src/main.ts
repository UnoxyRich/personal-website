import { Vector3 } from 'three'
import { clamp, mix, ramp } from './engine/math.ts'
import { loadAssets, Stage } from './engine/stage.ts'
import { at, chapters, look } from './story.ts'
import { Labels } from './ui/labels.ts'
import { Scroll } from './ui/scroll.ts'
import { Words } from './ui/words.ts'

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const root = document.documentElement
const curtain = $('#curtain')
curtain.classList.add('on')
chapters.forEach((c) => document.getElementById(c.id)!.style.setProperty('--length', String(c.length)))

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const words = new Words()
const scroll = new Scroll()
const stage = new Stage($('#stage'), await loadAssets((share) => (curtain.firstElementChild!.textContent = `Loading the scene, ${Math.round(share * 100)}%`)))
const labels = new Labels($('#labels'), $<SVGSVGElement>('#lines'), stage)
const meter = $('#meter')
const digits = meter.querySelector('b')!

let t = 0
let jump = false
const pointer = { x: 0, y: 0, dx: 0, dy: 0 }
let spin = 0,
  turning = 0,
  drag: { id: number; x: number } | null = null

function measure() {
  scroll.measure()
  stage.resize(innerWidth, innerHeight, Math.min(2, devicePixelRatio))
  labels.measure()
}
addEventListener('resize', measure)

// Long jumps dip to dark so the camera does not race through every chapter.
function go(index: number) {
  const target = index === 0 ? 0 : scroll.offset(index)
  if (calm.matches || Math.abs(index + chapters[index].read - t) > 1.7) {
    curtain.classList.add('on')
    setTimeout(() => {
      scrollTo({ top: target, behavior: 'instant' })
      jump = true
      curtain.classList.remove('on')
    }, 290)
  } else scrollTo({ top: target, behavior: 'smooth' })
}
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
  if (!link) return
  const id = link.hash.slice(1) as keyof typeof at
  if (!(id in at)) return
  event.preventDefault()
  history.pushState(null, '', id === 'top' ? location.pathname + location.search : link.hash)
  go(at[id])
})
addEventListener('popstate', () => go(at[(location.hash.slice(1) || 'top') as keyof typeof at] ?? 0))

addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') {
    pointer.x = (event.clientX / innerWidth) * 2 - 1
    pointer.y = (event.clientY / innerHeight) * 2 - 1
  }
  if (drag?.id === event.pointerId) {
    turning += ((event.clientX - drag.x) / Math.min(innerWidth, 900)) * 4.2
    drag.x = event.clientX
  }
  if (t < 0.4) stage.stir((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2)
})
stage.canvas.addEventListener('pointerdown', (event) => {
  if (t > 3.05 && t < 4.1) drag = { id: event.pointerId, x: event.clientX }
})
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => (drag = null))
root.addEventListener('pointerleave', () => (pointer.x = pointer.y = 0))

const whole = (n: number) => Math.round(n).toLocaleString('en-US')
function count(time: number) {
  // Measured steps: the full scene, what the seat can ever need, and what we draw.
  const all = 15878640,
    needed = 1854587,
    ours = stage.drawn
  const a = ramp(2.36, 2.88, time),
    b = ramp(3.46, 3.76, time)
  const value = Math.exp(mix(mix(Math.log(all), Math.log(needed), a), Math.log(ours), b))
  const text = whole(b === 1 ? ours : a === 1 && b === 0 ? needed : a === 0 ? all : value)
  if (digits.textContent !== text) digits.textContent = text
  meter.classList.toggle('on', (time > 1.02 && time < 3.92) || (time > 6.98 && time < 7.92))
}

const debug = { over: {} as Record<string, unknown>, t: -1 }
let last = performance.now()
function frame(now: number) {
  requestAnimationFrame(frame)
  if (document.hidden) return
  const seconds = Math.min(0.05, (now - last) / 1000)
  last = now
  const target = debug.t >= 0 ? debug.t : scroll.time
  const still = calm.matches
  if (jump || still || debug.t >= 0) t = target
  else t += (target - t) * (1 - Math.exp(-seconds * 9.5))
  if (Math.abs(target - t) < 1e-4) t = target
  jump = false
  const ease = 1 - Math.exp(-seconds * 4.2)
  pointer.dx += (pointer.x - pointer.dx) * ease
  pointer.dy += (pointer.y - pointer.dy) * ease
  spin += (turning - spin) * (1 - Math.exp(-seconds * 8))
  const view = look(t, { x: pointer.dx, y: pointer.dy, spin, aspect: innerWidth / innerHeight, still })
  stage.draw({ ...view, ...debug.over }, still ? 0 : seconds)
  words.update(t)
  labels.update(t, stage, stage.eye)
  count(t)
  root.classList.toggle('at-top', t < 0.3)
  $('nav').querySelectorAll('a').forEach((a) => {
    const i = at[a.hash.slice(1) as keyof typeof at]
    const here = i === at.waste ? t > 0.9 && t < 6.98 : i === at.proof ? t >= 6.98 && t < 8.05 : t >= 8.05 && t < 9.2
    if (here) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  })
}
measure()
await document.fonts.ready
measure()
if (location.hash.slice(1) in at) {
  scrollTo({ top: scroll.offset(at[location.hash.slice(1) as keyof typeof at]), behavior: 'instant' })
  t = scroll.time
}
requestAnimationFrame(frame)
requestAnimationFrame(() => {
  root.classList.add('ready')
  curtain.classList.remove('on')
})

if (import.meta.env.DEV) {
  const view = (e: number[], a: number[], focal = 2, shift = [0, 0]) =>
    (debug.over.lens = { eye: new Vector3(...e), aim: new Vector3(...a), focal, shift })
  Object.assign(window, { stage, debug, view, scroll, clamp })
}
Object.assign(window, { ready: true })
