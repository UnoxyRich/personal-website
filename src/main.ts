import { clamp, labels, mix, ramp, score, stops } from './timeline.ts'
import { Journey, WheelGesture } from './chapters.ts'
import { loadGeometry, loadSource } from './scene/geometry.ts'
import { setupAudit } from './audit.ts'
import type { Theatre } from './scene/theatre.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const body = document.body
const stage = $('#stage')
const menu = $<HTMLDialogElement>('#index')
const audit = $<HTMLDialogElement>('#audit')
const compare = $<HTMLButtonElement>('#compare')
const advance = $('#advance')
const motion = $('#motion')
const display = $('#display')
const passages = Array.from(document.querySelectorAll<HTMLElement>('.passage'))
const queries = {
  portrait: matchMedia('(max-aspect-ratio: 11/10)'),
  reduce: matchMedia('(prefers-reduced-motion: reduce)'),
}
let reduced = queries.reduce.matches
let subject = -1
let target = 0
let current = 0
let time = 0
let last = 0
let cycle = 0
let override: { level: number; origin: number; from: number; strength: number } | null = null
let light = 0
let angle = 0,
  angleTarget = 0
let titleOpacity = 1
let showingSource = false
let engine: Theatre | undefined
let suspended = false
let mouseX = 0,
  mouseY = 0
let tiltX = 0,
  tiltY = 0
let length = 1
const path = new Journey()
const wheel = new WheelGesture()
let sent = -1

const scrollRange = () => Math.max(1, document.documentElement.scrollHeight - innerHeight)

function syncScroll() {
  current = target = path.position
  const pixel = Math.round(length * target)
  if (Math.abs(scrollY - pixel) > 0.5) {
    sent = pixel
    scrollTo({ top: pixel, behavior: 'instant' })
  }
}

function go(p: number) {
  if (menu.open) menu.close()
  path.go(p, reduced)
  syncScroll()
  wake()
}

function step(direction: number) {
  path.step(direction, reduced)
  syncScroll()
  wake()
}

function controls() {
  const enabled = () =>
    !!engine && !menu.open && !audit.open && !suspended && body.classList.contains('ready')
  let startX = 0,
    startY = 0,
    startAngle = 0,
    axis = '',
    pointer = -1
  addEventListener(
    'wheel',
    (event) => {
      if (
        !enabled() ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
      )
        return
      if (!event.cancelable) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1
      const direction = wheel.push(event.deltaY * unit, performance.now())
      if (direction) step(direction)
    },
    { passive: false },
  )
  addEventListener('keydown', (event) => {
    if (!enabled() || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
    const k = event.key
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && current > 0.11) {
      event.preventDefault()
      angleTarget += ((k === 'ArrowLeft' ? -1 : 1) * Math.PI) / 12
      wake()
      return
    }
    if (k === ' ' && (event.target as Element)?.closest('button,a')) return
    if (!['Home', 'End', ' ', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(k)) return
    event.preventDefault()
    if (event.repeat) return
    if (k === 'Home' || k === 'End') go(k === 'Home' ? 0 : 1)
    else step(k === 'PageUp' || k === 'ArrowUp' || (k === ' ' && event.shiftKey) ? -1 : 1)
  })
  addEventListener('pointerdown', (e) => {
    if (!enabled() || !e.isPrimary || e.button !== 0 || (e.target as Element)?.closest('a,button,dialog'))
      return
    pointer = e.pointerId
    startX = e.clientX
    startY = e.clientY
    startAngle = angleTarget
    axis = ''
    path.press(pointer, startY)
    wake()
  })
  addEventListener('pointermove', (e) => {
    if (!path.held || pointer !== e.pointerId) return
    const dx = startX - e.clientX,
      dy = startY - e.clientY
    if (!axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
    }
    if (axis === 'x') {
      if (current <= 0.11) return
      angleTarget = startAngle + (dx * 2 * Math.PI) / Math.max(360, innerWidth * 0.67)
      body.classList.add('orbiting')
    } else {
      path.drag(pointer, e.clientY, innerHeight)
      syncScroll()
    }
    wake()
  })
  function release(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    pointer = -1
    body.classList.remove('orbiting')
    if (!path.held) return
    path.release(e.pointerId, reduced, e.type === 'pointercancel')
    if (
      !axis &&
      e.type === 'pointerup' &&
      current < 0.012 &&
      engine?.hitsLamp(startX / innerWidth, startY / innerHeight)
    ) {
      path.go(stops[0], reduced)
    }
    syncScroll()
    wake()
  }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  addEventListener('blur', () => {
    if (path.held) path.sync(current)
    body.classList.remove('orbiting')
    mouseX = mouseY = 0
  })
}

// Loading the larger model is optional. A late response must never change
// the mesh after the visitor has moved on to another chapter.
async function toggleSource(original: boolean) {
  showingSource = original
  const text = $('#compare span')
  if (original) {
    compare.disabled = true
    text.textContent = 'Loading source mesh…'
    try {
      const source = await loadSource()
      if (!showingSource) return
      engine?.compare(source)
    } catch {
      showingSource = false
      text.textContent = 'Retry source mesh'
      return
    } finally {
      compare.disabled = false
    }
  } else engine?.compare()
  compare.setAttribute('aria-pressed', String(original))
  text.textContent = original ? 'Show optimized mesh · 9,864' : 'Show source mesh · 40,928'
  wake()
}

function resize() {
  if (suspended || !body.classList.contains('playing')) return
  const before = length
  length = scrollRange()
  // A phone rotation should reframe the same subject. Ignore the smaller
  // changes made by mobile browser chrome during a native scroll gesture.
  // Preserve an explicit navigation that arrived before this resize event.
  const stillAtOldOffset = Math.abs(scrollY - Math.min(before * target, length)) < 2
  if (stillAtOldOffset && Math.abs(length / before - 1) > 0.065) scrollTo(0, Math.round(length * target))
  target = clamp(scrollY / length)
  engine?.resize(stage.clientWidth, stage.clientHeight, queries.portrait.matches)
  wake()
}

function updateMotion() {
  $('#motion span').textContent = reduced ? 'Use full motion' : 'Reduce motion'
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
  wake()
}

function setup() {
  // A browser may restore a pixel offset from the previous visit, including
  // an in-between frame with no caption. Only explicit chapter URLs skip Blue Hour.
  history.scrollRestoration = 'manual'
  body.classList.add('playing')
  updateMotion()
  length = scrollRange()
  const chapter = labels.findIndex((n) => location.hash === '#' + n.toLowerCase())
  current = target = chapter < 0 ? 0 : stops[chapter]
  path.sync(current)
  scrollTo(0, Math.round(length * target))
  controls()
  for (const nav of [$('.marker'), $('.index-list')]) {
    labels.forEach((label, i) => {
      const a = document.createElement('a')
      a.href = '#' + label.toLowerCase()
      a.setAttribute('aria-label', '0' + (i + 1) + ' ' + label)
      a.dataset.label = label
      a.style.setProperty('--order', String(i))
      a.dataset.index = String(i)
      if (nav.classList.contains('marker')) a.textContent = '0' + (i + 1)
      else {
        const number = document.createElement('small')
        number.textContent = '0' + (i + 1)
        a.append(number, label)
      }
      a.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        event.preventDefault()
        go(stops[i])
      })
      nav.appendChild(a)
    })
  }
  $('.brand').addEventListener('click', (e) => {
    if (!body.classList.contains('playing')) return
    e.preventDefault()
    go(0)
  })
  $('#index-open').addEventListener('click', () => {
    menu.showModal()
    wake()
  })
  menu.addEventListener('close', wake)
  $('#index-close').addEventListener('click', () => menu.close())
  compare.addEventListener('click', () => toggleSource(!showingSource))
  audit.addEventListener('close', wake)
  motion.addEventListener('click', () => {
    reduced = !reduced
    updateMotion()
  })
  queries.reduce.addEventListener('change', () => {
    reduced = queries.reduce.matches
    updateMotion()
  })
  advance.addEventListener('click', () => {
    if (current >= 0.98) go(0)
    else step(1)
  })
  display.addEventListener('click', () => {
    const level = light > 0.5 ? 0 : 1
    // Re-enter the authored lighting gradually over the next scroll gesture.
    override = { level, origin: current, from: light, strength: 0 }
    wake()
  })
  addEventListener(
    'scroll',
    () => {
      if (suspended) return
      if (sent >= 0 && Math.abs(scrollY - sent) <= 1) {
        sent = -1
        return
      }
      sent = -1
      target = clamp(scrollY / length)
      path.sync(target)
      wake()
    },
    { passive: true },
  )
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || menu.open || audit.open || path.held) return
    body.classList.toggle(
      'over-lamp',
      current < 0.012 && !!engine?.hitsLamp(e.clientX / innerWidth, e.clientY / innerHeight),
    )
    if (reduced) return
    engine?.ripple(e.clientX / innerWidth, e.clientY / innerHeight)
    mouseX = (e.clientX / innerWidth - 0.5) * 2
    mouseY = (e.clientY / innerHeight - 0.5) * 2
    wake()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    mouseX = mouseY = 0
    body.classList.remove('over-lamp')
    wake()
  })
}

function wake() {
  if (!cycle && engine && !suspended && !document.hidden && !audit.open) cycle = requestAnimationFrame(render)
}

function render(now: number) {
  cycle = 0
  if (!engine || suspended || document.hidden || audit.open) return
  const delta = Math.min(0.06, (now - last) / 1000)
  last = now
  const follow = (source: number, end: number, speed: number) =>
    reduced || Math.abs(end - source) < 0.000035 ? end : end + (source - end) * Math.exp(-delta * speed)
  if (path.active) {
    path.tick(delta, reduced)
    syncScroll()
  } else {
    current = follow(current, target, 13)
    path.sync(current)
  }
  const frame = score(current)
  if (override) {
    const release = ramp(0, 0.058, Math.abs(current - override.origin))
    if (release === 1) override = null
    else {
      override.strength = follow(override.strength, 1, 9)
      light = mix(override.from, override.level, override.strength)
      light = mix(light, frame.light, release)
    }
  }
  if (!override) light = frame.light
  if (frame.subject !== subject) {
    subject = frame.subject
    body.classList.toggle('inspecting', subject >= 0)
    body.classList.remove('over-lamp')
    if (subject !== 1 && showingSource) void toggleSource(false)
    document.querySelectorAll<HTMLAnchorElement>('a[data-index]').forEach((a) => {
      if (Number(a.dataset.index) === subject) a.setAttribute('aria-current', 'step')
      else a.removeAttribute('aria-current')
    })
  }
  const toStart = current >= 0.98
  advance.classList.toggle('return', toStart)
  const text = toStart ? 'Back to start' : current < 0.11 ? 'Scroll to inspect' : 'Next chapter'
  if ($('#advance span').textContent !== text) $('#advance span').textContent = text
  const color = light > 0.5
  const title = color ? 'View wireframe' : 'Render in color'
  if (display.title !== title) {
    $('#display span').textContent = color ? 'Wireframe' : 'Render'
    display.classList.toggle('is-color', color)
    display.setAttribute('aria-label', title)
    display.title = title
  }
  passages.forEach((passage, i) => {
    const opacity = frame.copy[i]
    if (passage.style.opacity === String(opacity)) return
    passage.inert = opacity < 0.3
    passage.style.opacity = String(opacity)
    passage.style.transform = 'translateY(calc(-50% + ' + (reduced ? 0 : 15 * (1 - opacity)) + 'px))'
  })
  if (!reduced) time += delta
  const parallax = reduced ? 0 : frame.light
  tiltX = follow(tiltX, mouseX, 3.1)
  tiltY = follow(tiltY, mouseY, 3.1)
  if (current <= 0.043) angleTarget = angle = 0
  if (!path.held && frame.arrival === 1 && Math.abs(angleTarget) > Math.PI) {
    const fullTurns = 2 * Math.PI * Math.round(angleTarget / (2 * Math.PI))
    angleTarget -= fullTurns
    angle -= fullTurns
  }
  angle = follow(angle, angleTarget, 18)
  titleOpacity = follow(titleOpacity, menu.open ? 0 : 1, 13)
  try {
    if (!reduced) engine.measure(delta)
    engine.orbit(angle)
    engine.draw(frame, light, time, tiltX * parallax, tiltY * parallax, frame.copy[0] * titleOpacity)
  } catch (error) {
    fallback(error)
    return
  }
  if (!body.classList.contains('ready')) body.classList.add('ready')
  if (!reduced || current !== target || (path.active && !path.held)) wake()
}

function showText() {
  if (cycle) cancelAnimationFrame(cycle)
  path.sync(current)
  cycle = 0
  if (menu.open) menu.close()
  if (audit.open) audit.close()
  body.classList.remove('playing', 'ready', 'inspecting', 'orbiting')
  for (const passage of passages) {
    passage.inert = false
    passage.style.removeProperty('opacity')
    passage.style.removeProperty('transform')
  }
  if (subject >= 0) passages[current < 0.106 ? 0 : subject + 1].scrollIntoView({ block: 'center' })
}

function fallback(error: unknown) {
  console.error('The real-time scene is unavailable.', error)
  engine = undefined
  showText()
}

async function start() {
  if (!('DecompressionStream' in window) || !window.WebGL2RenderingContext) return
  setup()
  let loaded = 0
  const progress = () => {
    $('.loader output').textContent = String(Math.min(100, Math.round((++loaded / 6) * 100))) + '%'
  }
  const [module, library] = await Promise.all([
    import('./scene/theatre.ts').then((m) => {
      progress()
      return m
    }),
    loadGeometry(progress),
  ])
  engine = new module.Theatre(stage, library)
  setupAudit(audit, library.lantern)
  const canvas = $('#stage canvas')
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    suspended = true
    showText()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (!engine) return
    body.classList.add('playing')
    scrollTo(0, current * (document.documentElement.scrollHeight - innerHeight))
    suspended = false
    resize()
  })
  light = score(current).light
  progress()
  // resize() schedules the first frame. Keep exactly one frame in flight.
  resize()
}

start().catch(fallback)
