import { clamp, cue, labels, mix, ramp, score, stops } from './timeline.ts'
import { loadGeometry } from './scene/geometry.ts'
import type { Theatre } from './scene/theatre.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const body = document.body
const stage = $('#stage')
const menu = $<HTMLDialogElement>('#index')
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
let engine: Theatre | undefined
let suspended = false
let mouseX = 0,
  mouseY = 0
let tiltX = 0,
  tiltY = 0
let length = 1

const scrollRange = () => Math.max(1, document.documentElement.scrollHeight - innerHeight)

function go(p: number) {
  if (menu.open) menu.close()
  scrollTo({ top: Math.round(length * p), behavior: reduced ? 'instant' : 'smooth' })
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
  body.classList.add('playing')
  updateMotion()
  length = scrollRange()
  target = clamp(scrollY / length)
  current = target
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
  $('#index-open').addEventListener('click', () => menu.showModal())
  $('#index-close').addEventListener('click', () => menu.close())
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
    else go(cue.find((stop) => stop > target + 0.02) ?? 1)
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
      target = clamp(scrollY / length)
      wake()
    },
    { passive: true },
  )
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reduced || menu.open) return
    mouseX = (e.clientX / innerWidth - 0.5) * 2
    mouseY = (e.clientY / innerHeight - 0.5) * 2
    wake()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    mouseX = mouseY = 0
    wake()
  })
  const chapter = labels.findIndex((n) => location.hash === '#' + n.toLowerCase())
  if (chapter >= 0) {
    current = target = stops[chapter]
    scrollTo(0, length * target)
  }
}

function wake() {
  if (!cycle && engine && !suspended && !document.hidden) cycle = requestAnimationFrame(render)
}

function render(now: number) {
  cycle = 0
  if (!engine || suspended || document.hidden) return
  const delta = Math.min(0.06, (now - last) / 1000)
  last = now
  const follow = (source: number, end: number, speed: number) =>
    reduced || Math.abs(end - source) < 0.000035 ? end : end + (source - end) * Math.exp(-delta * speed)
  current = follow(current, target, 13)
  const frame = score(current, reduced)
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
    document.querySelectorAll<HTMLAnchorElement>('a[data-index]').forEach((a) => {
      if (Number(a.dataset.index) === subject) a.setAttribute('aria-current', 'step')
      else a.removeAttribute('aria-current')
    })
  }
  const toStart = current >= 0.98
  advance.classList.toggle('return', toStart)
  const text = toStart
    ? 'Back to start'
    : current < 0.107
      ? 'Scroll to explore'
      : current > 0.898
        ? 'Into nightfall'
        : 'Next scene'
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
    passage.style.opacity = String(opacity)
    passage.style.transform = 'translateY(calc(-50% + ' + (reduced ? 0 : 15 * (1 - opacity)) + 'px))'
  })
  if (!reduced) time += delta
  tiltX = follow(tiltX, reduced ? 0 : mouseX, 3.1)
  tiltY = follow(tiltY, reduced ? 0 : mouseY, 3.1)
  try {
    if (!reduced) engine.measure(delta)
    engine.draw(frame, light, time, tiltX, tiltY)
  } catch (error) {
    fallback(error)
    return
  }
  if (!body.classList.contains('ready')) body.classList.add('ready')
  if (!reduced || current !== target) wake()
}

function showText() {
  if (cycle) cancelAnimationFrame(cycle)
  cycle = 0
  if (menu.open) menu.close()
  body.classList.remove('playing', 'ready')
  for (const passage of passages) {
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
    $('output').textContent = String(Math.min(100, Math.round((++loaded / 6) * 100))) + '%'
  }
  const [module, library] = await Promise.all([
    import('./scene/theatre.ts').then((m) => {
      progress()
      return m
    }),
    loadGeometry(progress),
  ])
  engine = new module.Theatre(stage, library)
  const canvas = $('canvas')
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
  light = score(current, reduced).light
  progress()
  // resize() schedules the first frame. Keep exactly one frame in flight.
  resize()
}

start().catch(fallback)
