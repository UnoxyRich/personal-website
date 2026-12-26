import { Vector3 } from 'three'
import { clamp, mix, ramp } from './engine/math.ts'
import { loadAssets, Stage } from './engine/stage.ts'
import { at, chapters, look, poses } from './story.ts'
import { Compare } from './ui/compare.ts'
import { Follow } from './ui/follow.ts'
import { Labels } from './ui/labels.ts'
import { Pace } from './ui/pace.ts'
import { Scroll } from './ui/scroll.ts'
import { Words } from './ui/words.ts'

const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const root = document.documentElement
const curtain = $('#curtain')
// Anything that stops the 3D scene leaves the plain page behind.
const plain = (reason: unknown) => {
  console.warn('The 3D scene could not start.', reason)
  root.classList.remove('live', 'at-top', 'ready')
  Object.assign(window, { ready: false })
}
// Leave the document readable even if the module itself fails to download.
if ('WebGL2RenderingContext' in window && 'DecompressionStream' in window) {
  root.classList.add('live')
  await start().catch(plain)
}

async function start() {
  curtain.classList.add('on')
  chapters.forEach((c) => document.getElementById(c.id)!.style.setProperty('--length', String(c.length)))

  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const touch = matchMedia('(pointer: coarse)')
  const words = new Words()
  const scroll = new Scroll()
  const pace = new Pace()
  const follow = new Follow()
  const stage = new Stage($('#stage'), await loadAssets((share) => (curtain.firstElementChild!.textContent = `Loading the scene, ${Math.round(share * 100)}%`)))
  stage.canvas.addEventListener('webglcontextlost', () => plain('The graphics context was lost.'))
  const labels = new Labels($('#labels'), stage)
  const compare = new Compare($('#stage'))
  const meter = $('#meter')
  const digits = meter.querySelector('b')!,
    unit = meter.querySelector('span')!

  let t = calm.matches ? poses[0] : 0
  let jump = false
  let dipping = false
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 }
  let spin = 0,
    turning = 0,
    drag: { id: number; x: number } | null = null

  let lifts: number[] = []
  function measure() {
    words.measure()
    scroll.measure()
    stage.resize(innerWidth, touch.matches ? $('#stage').clientHeight : innerHeight, Math.min(2, devicePixelRatio) * pace.scale)
    labels.measure()
    // The numbers on the page follow what this device really draws.
    compare.count(stage.drawn)
    const caption = $('#proof .words').getBoundingClientRect()
    $('#compare').style.setProperty('--caption-space', `${Math.max(0, innerHeight - caption.top + 10)}px`)
    $('#sky').textContent = String(stage.flight.shown)
    // On phones the counter stands on top of the words.
    const tall = innerWidth / innerHeight < 0.9 || innerWidth <= 768
    lifts = [...document.querySelectorAll('.words')].map((w) => (tall ? innerHeight - w.getBoundingClientRect().top + 14 : 0))
    // Keep the last sky clear where its words are.
    const box = $('#play .words').getBoundingClientRect()
    stage.keep = [
      (box.left + box.width / 2) / innerWidth * 2 - 1,
      1 - ((box.top + box.height / 2) / innerHeight) * 2,
      (box.width / 2 + 34) / (innerWidth / 2),
      (box.height / 2 + 34) / (innerHeight / 2),
    ]
  }
  // The address bar of a phone changes the height while scrolling. The picture already
  // covers the taller size, so only real changes count.
  let size = [innerWidth, innerHeight]
  addEventListener('resize', () => {
    if (!root.classList.contains('live')) return
    const [w, h] = size
    if (touch.matches && innerWidth === w && Math.abs(innerHeight - h) < 160) return
    size = [innerWidth, innerHeight]
    measure()
  })

  // Long jumps dip to dark so the camera does not race through every chapter.
  // Resolve old bookmarks without advertising a retired section in navigation.
  const chapterHash = () => location.hash === '#labs' ? 'research' : location.hash.slice(1) as keyof typeof at
  if (location.hash === '#labs') history.replaceState(null, '', '#research')
  let pendingJump = 0
  function go(index: number) {
    clearTimeout(pendingJump)
    if (!root.classList.contains('live')) return
    const target = index === 0 ? 0 : scroll.offset(index)
    if (calm.matches || Math.abs(index + chapters[index].read - t) > 1.7) {
      curtain.classList.add('on')
      pendingJump = window.setTimeout(() => {
        if (!root.classList.contains('live')) return
        scrollTo({ top: target, behavior: 'instant' })
        jump = true
        curtain.classList.remove('on')
        document.getElementById(chapters[index].id)!.focus({ preventScroll: true })
      }, 290)
    } else {
      curtain.classList.remove('on')
      document.getElementById(chapters[index].id)!.focus({ preventScroll: true })
      scrollTo({ top: target, behavior: 'smooth' })
    }
  }
  document.addEventListener('click', (event) => {
    if (!root.classList.contains('live') || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link) return
    const id = link.hash.slice(1) as keyof typeof at
    if (!Object.hasOwn(at, id)) return
    event.preventDefault()
    history.pushState(null, '', id === 'top' ? location.pathname + location.search : link.hash)
    go(at[id])
  })
  addEventListener('popstate', () => {
    const id = chapterHash()
    go(Object.hasOwn(at, id) ? at[id] : 0)
  })

  addEventListener('wheel', (event) => follow.wheel(event), { passive: true })
  addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      pointer.x = (event.clientX / innerWidth) * 2 - 1
      pointer.y = (event.clientY / innerHeight) * 2 - 1
    }
    if (drag?.id === event.pointerId) {
      turning += ((event.clientX - drag.x) / Math.min(innerWidth, 900)) * 4.2
      drag.x = event.clientX
    }
    if (t < 0.4 || (t > 7 && t < 8)) stage.stir((event.clientX / innerWidth) * 2 - 1, 1 - (event.clientY / innerHeight) * 2)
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
      needed = 1855872,
      ours = stage.drawn
    const a = ramp(2.36, 2.88, time),
      b = ramp(3.46, 3.76, time)
    const value = Math.exp(mix(mix(Math.log(all), Math.log(needed), a), Math.log(ours), b))
    let text = whole(b === 1 ? ours : a === 1 && b === 0 ? needed : a === 0 ? all : value),
      name = 'triangles to draw'
    if (time > 5) {
      const pixels = stage.width * stage.height * stage.ratio ** 2
      text = whole(pixels * (1 - 0.75 * ramp(6.36, 6.48, time)))
      name = 'pixels to draw on your screen'
    }
    if (digits.textContent !== text) digits.textContent = text
    if (unit.textContent !== name) unit.textContent = name
    const lift = lifts[Math.floor(time)]
    meter.style.bottom = lift ? `${lift}px` : ''
    meter.classList.toggle('on', (time > 1.02 && time < 3.92) || (time > 6.2 && time < 6.9))
  }

  // The view of one moment in the story, without the pointer or anything else that moves.
  const at0 = (time: number) => look(time, { x: 0, y: 0, spin: 0, line: 0.5, loose: 1, still: false, width: stage.width, height: stage.height, ratio: stage.ratio })

  const debug = { over: {} as Record<string, unknown>, t: -1, hold: false, now: 0 }
  let last = performance.now()
  function frame(now: number) {
    if (!root.classList.contains('live')) return
    requestAnimationFrame(frame)
    if (document.hidden || debug.hold) return
    const seconds = Math.min(0.05, (now - last) / 1000)
    compare.tick(now - last)
    if (debug.t < 0) {
      const change = pace.tick(now - last, seconds, stage.level, () => stage.cost([at0(t)], 1))
      if (change === 'level') stage.use(stage.level - 1)
      if (change !== 'none') measure()
    }
    last = now
    const still = calm.matches
    const target = debug.t >= 0 ? debug.t : still ? poses[Math.floor(scroll.time + 0.35)] ?? poses[poses.length - 1] : scroll.time
    if (still && target !== t && debug.t < 0) {
      // One still picture per chapter, changed behind a short dip.
      if (!dipping) {
        dipping = true
        curtain.classList.add('on')
        setTimeout(() => {
          t = poses[Math.floor(scroll.time + 0.35)] ?? poses[poses.length - 1]
          dipping = false
          curtain.classList.remove('on')
        }, 290)
      }
    } else if (jump || debug.t >= 0) {
      t = target
      follow.jump(scroll.y)
    }
    else if (!still) t = scroll.at(follow.step(scroll.y, seconds))
    jump = false
    debug.now = t
    const ease = 1 - Math.exp(-seconds * 4.2)
    pointer.dx += (pointer.x - pointer.dx) * ease
    pointer.dy += (pointer.y - pointer.dy) * ease
    spin += (turning - spin) * (1 - Math.exp(-seconds * 8))
    const view = look(t, { x: pointer.dx, y: pointer.dy, spin, width: stage.width, height: stage.height, ratio: stage.ratio, line: compare.shown, loose: compare.loose, still })
    stage.draw({ ...view, ...debug.over }, still ? 0 : seconds)
    words.update(t)
    labels.update(t, stage, stage.eye)
    compare.update(view.split, seconds)
    count(t)
    root.classList.toggle('at-top', t < 0.3)
    $('nav').querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
      const i = at[a.hash.slice(1) as keyof typeof at]
      const here = i === at.waste ? t > 0.9 && t < 6.98 : i === at.proof ? t >= 6.98 && t < 8.05 : i === at.research ? t >= 8.05 && t < 9.2 : t >= 9.2
      if (here !== a.hasAttribute('aria-current')) {
        if (here) a.setAttribute('aria-current', 'true')
        else a.removeAttribute('aria-current')
      }
    })
  }
  measure()
  await document.fonts.ready
  measure()
  if (Object.hasOwn(at, chapterHash())) {
    scrollTo({ top: scroll.offset(at[chapterHash()]), behavior: 'instant' })
    t = scroll.time
    follow.jump(scroll.y)
  }
  // Everything the story will need, prepared while the curtain is still closed.
  await stage.warm([0.01, 0.6, 2.7, 3.42, 4.7, 5.5, 6.6, 7.5, 8.6, 9.3, 9.9].map(at0))
  // Pick the best quality this device can hold, judged by its most demanding views.
  const heavy = () => Pace.fit(stage.cost([0.01, 1.4, 9.3].map(at0)))
  let fit = heavy()
  for (const least of [0.62, 0.58]) {
    if (fit >= least || stage.level === 0) break
    stage.use(stage.level - 1)
    measure()
    fit = heavy()
  }
  pace.start(fit)
  measure()
  requestAnimationFrame(frame)
  // Later pictures are handed to the graphics card only while nothing moves.
  const calmMoment = async () => {
    const until = performance.now() + 8000
    let quiet = 0
    while (quiet < 12 && performance.now() < until) {
      await new Promise(requestAnimationFrame)
      quiet = follow.resting ? quiet + 1 : 0
    }
  }
  void stage.finish(calmMoment).catch(plain)
  requestAnimationFrame(() => {
    if (!root.classList.contains('live')) return
    root.classList.add('ready')
    curtain.classList.remove('on')
  })

  if (import.meta.env.DEV) {
    const view = (e: number[], a: number[], focal = 2, shift = [0, 0]) =>
      (debug.over.lens = { eye: new Vector3(...e), aim: new Vector3(...a), focal, shift })
    Object.assign(window, { stage, debug, view, look, scroll, clamp })
  }
  Object.assign(window, { ready: true })
}
