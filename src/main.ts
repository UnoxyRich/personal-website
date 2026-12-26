import { caption, traceAt } from './scene/arc.ts'
import { finishAt, mix, ramp, openingFrame } from './timeline.ts'
import { poses, rest } from './parts.ts'
import { chapterAt, openingOffset, lastStop, loopEnd, nameOf, notes, route } from './tour.ts'
import { bound, destination, dragTo, positionAt } from './chapters.ts'
import { loadGeometry, loadSource } from './scene/geometry.ts'
import { setupAudit } from './audit.ts'
import type { Theatre } from './scene/theatre.ts'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const body = document.body
const field = $('#field')
const noteArea = $('.field-note')
const cue = $('#advance span')
const finishLabel = $('#display span')
let activeStop = -1
body.style.setProperty('--length', String(loopEnd))
const stage = $('#stage')
const menu = $<HTMLDialogElement>('#index')
const scenes = $<HTMLDialogElement>('#scenes')
const partButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-part]'))
const playback = $<HTMLButtonElement>('#cycle')
const audit = $<HTMLDialogElement>('#audit')
const workflow = $<HTMLDialogElement>('#workflow')
const overlay = () => scenes.open || audit.open || workflow.open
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
let inspecting = false
let paused = false
let elapsed = 0
let selected = -1
const pose = { ...rest }
let orbitTime = 0
let current = 0
let time = 0
let last = 0
let cycle = 0
let override: { level: number; origin: number; from: number; strength: number } | null = null
let light = 0
let graphite = false
let showGrid = true
let angle = 0,
  angleTarget = 0

let showingSource = false
let engine: Theatre | undefined
let suspended = false
let mouseX = 0,
  mouseY = 0
let tiltX = 0,
  tiltY = 0
let length = 1
let pointer = -1

const scrollRange = () => Math.max(1, (document.documentElement.scrollHeight - innerHeight) / loopEnd)
const readPosition = () => positionAt(scrollY, length)

// The page offset is the playhead. No timer, snap target, or queued step
// can move it when a gesture ends. Read back the actual browser offset.
function seek(p: number) {
  scrollTo({ top: Math.round(length * bound(p)), behavior: 'instant' })
  current = readPosition()
  wake()
}

// The annotated lamp is an optional technical view. No scroll coordinate
// or swipe can enter it. Leave the wide tour at its current scene.
function study(open: boolean) {
  if (open === inspecting) return
  inspecting = open
  activeStop = -1
  override = null
  paused = reduced
  elapsed = orbitTime = 0
  angle = angleTarget = 0
  selectPart(-1)
  Object.assign(pose, rest)
  if (showingSource) void toggleSource(false)
  updatePlayback()
  wake()
}
function go(p: number) {
  study(false)
  if (menu.open) menu.close()
  engine?.flight.retry()
  seek(p)
}

function step(direction: number) {
  if (pointer < 0) go(destination(readPosition(), direction, length))
}

function controls() {
  const enabled = () => !!engine && !menu.open && !overlay() && !suspended && body.classList.contains('ready')
  let startX = 0,
    startY = 0,
    startAngle = 0,
    axis = '',
    start = 0
  addEventListener(
    'wheel',
    (event) => {
      if (!enabled() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      // Let the browser own vertical wheel input, including precision
      // trackpads. Translate a horizontal swipe by its actual distance.
      if (!event.cancelable || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1
      scrollBy({ top: event.deltaX * unit, behavior: 'instant' })
    },
    { passive: false },
  )
  addEventListener('keydown', (event) => {
    if (!enabled() || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
    const k = event.key
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && inspecting) {
      event.preventDefault()
      angleTarget += ((k === 'ArrowLeft' ? -1 : 1) * Math.PI) / 12
      wake()
      return
    }
    if (k === ' ' && (event.target as Element)?.closest('button,a')) return
    if (
      !['Home', 'End', ' ', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(
        k,
      )
    )
      return
    event.preventDefault()
    if (event.repeat) return
    if (k === 'Home' || k === 'End') go(k === 'Home' ? 0 : lastStop)
    else
      step(k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp' || (k === ' ' && event.shiftKey) ? -1 : 1)
  })
  // A swipe may start on an editor link. Keep true taps clickable while
  // letting the same vertical gesture advance the camera across the hero.
  let slidOnLink = false
  addEventListener(
    'click',
    (e) => {
      if (slidOnLink && e.detail && (e.target as Element)?.closest('.pipeline')) {
        e.preventDefault()
        e.stopPropagation()
      }
    },
    true,
  )
  addEventListener('pointerdown', (e) => {
    if (!enabled() || !e.isPrimary || e.button !== 0) return
    slidOnLink = false
    const element = e.target as Element
    if (element.closest('a,button,dialog') && !element.closest('.pipeline')) return
    pointer = e.pointerId
    engine?.flight.retry()
    startX = e.clientX
    startY = e.clientY
    startAngle = angleTarget
    axis = ''
    start = readPosition()
    wake()
  })
  addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId) return
    const dx = startX - e.clientX,
      dy = startY - e.clientY
    if (!axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      slidOnLink = true
    }
    if (axis === 'x' && inspecting) {
      angleTarget = startAngle + (dx * 2 * Math.PI) / Math.max(360, innerWidth * 0.67)
      body.classList.add('orbiting')
    } else {
      study(false)
      const horizontal = axis === 'x'
      const span = horizontal ? Math.min(length, innerWidth * 0.78) : length
      seek(dragTo(start, horizontal ? dx : dy, span))
      body.classList.add('orbiting')
    }
    wake()
  })
  function release(e: PointerEvent) {
    if (pointer !== e.pointerId) return
    pointer = -1
    body.classList.remove('orbiting')
    wake()
  }
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  addEventListener('blur', () => {
    pointer = -1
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
  text.textContent = original ? 'Use optimized' : 'Show source'
  wake()
}

function resize() {
  if (suspended || !body.classList.contains('playing')) return
  const before = length
  length = scrollRange()
  // A phone rotation should reframe the same subject. Ignore the smaller
  // changes made by mobile browser chrome during a native scroll gesture.
  // Preserve an explicit navigation that arrived before this resize event.
  const stillAtOldOffset = Math.abs(scrollY - Math.min(before * current, length * loopEnd)) < 2
  if (stillAtOldOffset && Math.abs(length / before - 1) > 0.065)
    scrollTo(0, Math.round(length * bound(current)))
  current = readPosition()
  if (!scenes.open && !workflow.open)
    engine?.resize(stage.clientWidth, stage.clientHeight, queries.portrait.matches)
  if (menu.open) updatePower()
  wake()
}

function updateMotion() {
  motion.setAttribute('aria-pressed', String(reduced))
  $('#motion b').textContent = reduced ? 'On' : 'Off'
  paused = reduced
  if (reduced) elapsed = orbitTime = 0
  updatePlayback()
  document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
  wake()
}

function updateTotals(stop: number) {
  const stats = engine?.flight.stats(stop)
  $('#field .totals').textContent = stats
    ? stats.label + '  ·  ' + stats.range.map((n) => n.toLocaleString('en-US')).join(' → ') + ' triangles'
    : ''
}
function updatePower() {
  if (!engine) return
  const { low, width, height } = engine.budget
  for (const id of ['#power', '#budget']) $(id).setAttribute('aria-pressed', String(low))
  $('#budget b').textContent = low ? 'On' : 'Off'
  $('#live-budget').textContent =
    (low ? '779,934' : '1,559,868') + ' opening leaf triangles  ·  ' + width + ' × ' + height + ' px'
}
function changePower() {
  if (!engine) return
  engine.power(!engine.budget.low)
  updatePower()
  wake()
}
function updatePlayback() {
  const title = paused ? 'Play mesh cycle' : 'Pause mesh cycle'
  playback.setAttribute('aria-label', title)
  playback.title = title
  playback.classList.toggle('paused', paused)
  $('#cycle span').textContent = paused ? 'Play cycle' : 'Pause cycle'
}
function lockFinish(level: number) {
  if (inspecting) {
    paused = true
    updatePlayback()
  }
  override = { level, origin: current, from: light, strength: 0 }
  wake()
}
function selectPart(index: number) {
  selected = index
  partButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(index === i)))
  engine?.select(index)
  if (selected >= 0 && !paused) {
    paused = true
    updatePlayback()
  }
  wake()
}
function setup() {
  // A browser may restore a pixel offset from the previous visit, including
  // an in-between frame with no caption. Only explicit chapter URLs skip Blue Hour.
  history.scrollRestoration = 'manual'
  body.classList.add('playing')
  updateMotion()
  length = scrollRange()
  current = 0
  inspecting = ['#assembly', '#topology', '#scale', '#precision'].includes(location.hash)
  scrollTo(0, 0)
  controls()
  $('#study-open').addEventListener('click', () => {
    workflow.close()
    study(true)
  })
  let visit = 0
  document.querySelectorAll<HTMLButtonElement>('[data-workflow]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!engine || overlay() || suspended) return
      const id = ++visit
      workflow.showModal()
      workflow.scrollTop = 0
      $('.editor-status').textContent = 'Loading imported mesh…'
      try {
        const { openWorkflow } = await import('./scene/workflow.ts')
        if (workflow.open && visit === id)
          openWorkflow(workflow, engine, () => reduced, button.dataset.workflow)
      } catch (error) {
        if (!workflow.open || visit !== id) return
        console.error(error)
        $('.editor-status').textContent = 'Unable to load the viewer. Close and reopen to retry.'
      }
    })
  })
  $('#workflow-close').addEventListener('click', () => workflow.close())
  workflow.addEventListener('close', wake)
  $('#scenes-open').addEventListener('click', async () => {
    if (!engine || scenes.open) return
    scenes.showModal()
    $('.scene-status').textContent = 'Loading the garden…'
    try {
      const { openCollection } = await import('./scene/collection.ts')
      if (scenes.open) await openCollection(scenes, engine, () => reduced)
    } catch (error) {
      console.error(error)
      $('.scene-status').textContent = 'Unable to load the scenes. Close and reopen to retry.'
    }
  })
  $('#scenes-close').addEventListener('click', () => scenes.close())
  scenes.addEventListener('close', wake)
  $('#budget').addEventListener('click', changePower)
  $('#power').addEventListener('click', changePower)
  playback.addEventListener('click', () => {
    if (reduced) {
      reduced = false
      updateMotion()
    } else {
      paused = !paused
    }
    if (!paused) {
      if (selected >= 0) selectPart(-1)
      if (override) elapsed = light > 0.5 ? 0 : 5.35
      override = null
    }
    updatePlayback()
    wake()
  })
  partButtons.forEach((button, i) =>
    button.addEventListener('click', () => selectPart(selected === i ? -1 : i)),
  )
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.open && !overlay()) {
      if (selected !== -1) selectPart(-1)
      else study(false)
    }
  })
  $('.brand').addEventListener('click', (e) => {
    if (!body.classList.contains('playing')) return
    e.preventDefault()
    go(0)
  })
  $('#index-open').addEventListener('click', () => {
    updatePower()
    menu.showModal()
    wake()
  })
  menu.addEventListener('close', wake)
  $('#index-close').addEventListener('click', () => menu.close())
  compare.addEventListener('click', () => {
    const original = !showingSource
    void toggleSource(original)
    if (original) lockFinish(0)
  })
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
    if (inspecting) study(false)
    else if (current >= lastStop - caption) go(0)
    else go(Math.floor(current + caption) + 1)
  })
  display.addEventListener('click', () => {
    if (graphite) {
      showGrid = !showGrid
      wake()
    } else lockFinish(light > 0.5 ? 0 : 1)
  })
  addEventListener(
    'scroll',
    () => {
      if (suspended || overlay()) return
      const p = readPosition()
      if (p === current) return
      study(false)
      engine?.flight.retry()
      current = p
      wake()
    },
    { passive: true },
  )
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', wake)
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || menu.open || overlay() || pointer >= 0) return
    if (reduced) return
    engine?.ripple(e.clientX / innerWidth, e.clientY / innerHeight)
    mouseX = (e.clientX / innerWidth - 0.5) * 2
    mouseY = (e.clientY / innerHeight - 0.5) * 2
    wake()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    mouseX = mouseY = 0
    wake()
  })
}

function wake() {
  if (!cycle && engine && !suspended && !document.hidden && !overlay()) cycle = requestAnimationFrame(render)
}

function render(now: number) {
  cycle = 0
  if (!engine || suspended || document.hidden || overlay()) return
  const delta = last ? Math.min(0.06, (now - last) / 1000) : 1 / 60
  last = now
  const follow = (source: number, end: number, speed: number) =>
    reduced || Math.abs(end - source) < 0.000035 ? end : end + (source - end) * Math.exp(-delta * speed)
  const p = engine.flight.prepare(current, engine.budget.low, stage.clientWidth / stage.clientHeight)
  if (p === undefined) {
    // Asset completion and further input both wake the playhead.
    // Do not count network latency against the GPU's frame budget.
    last = 0
    return
  }
  const frame = openingFrame(inspecting)
  const trace = inspecting ? 0 : traceAt(p - Math.floor(p))
  if (!inspecting) frame.copy[0] = Math.abs(openingOffset(p)) < 0.5 ? 1 - trace : 0
  const stop = chapterAt(p)
  const returning = inspecting || p >= lastStop - caption
  const action = inspecting
    ? 'Back to the garden'
    : returning
      ? p >= loopEnd - caption
        ? 'Back to start'
        : 'Back to Kōyō'
      : p <= caption
        ? 'Scroll to explore'
        : 'Next scene'
  if (cue.textContent !== action) {
    advance.classList.toggle('return', returning)
    cue.textContent = action
  }
  if (activeStop !== Math.round(p)) {
    activeStop = Math.round(p)
    body.classList.toggle('inspecting', inspecting)
    body.classList.toggle('touring', !inspecting && stop > 0)
    field.hidden = inspecting || stop === 0
    if (!field.hidden) {
      const id = route[stop],
        note = notes[id]
      $('#field-index').textContent = 'Kōyō  /  ' + String(stop + 1).padStart(2, '0') + ' of 09'
      $('#field-topic').textContent = note.topic
      $('#field h2').textContent = nameOf(id)
      $('#field p').textContent = note.detail
      updateTotals(stop)
      field.dataset.scene = id
    }
  }
  const shift = p - Math.round(p)
  if (!field.hidden && route[stop] === '02' && field.dataset.budget !== String(engine.budget.low)) {
    field.dataset.budget = String(engine.budget.low)
    updateTotals(stop)
  }
  if (!field.hidden) {
    const reveal = 1 - trace
    noteArea.style.translate = reduced ? '' : Math.sign(-shift) * 36 * (1 - reveal) + 'px 0'
    field.style.opacity = String(reveal)
    field.inert = reveal < 0.25
  }
  if (inspecting && !paused && !reduced && pointer < 0 && selected < 0 && !menu.open) {
    elapsed += delta
    orbitTime += delta
  }
  const auto = mix(1, finishAt(elapsed), frame.copy[1])
  graphite = trace >= 0.5
  if (trace === 1) override = null
  if (trace === 0) showGrid = true
  engine.flight.grid(showGrid)
  if (override) {
    const release = ramp(0, 0.22, Math.abs(current - override.origin))
    if (release === 1) override = null
    else {
      override.strength = follow(override.strength, 1, 8)
      light = mix(mix(override.from, override.level, override.strength), auto, release)
    }
  }
  if (!override) light = auto
  const goal = selected < 0 ? rest : poses[selected]
  for (const key of ['y', 'pitch', 'yaw', 'close'] as const) pose[key] = follow(pose[key], goal[key], 6)
  const focus = frame.copy[1]
  frame.close = pose.close * focus
  frame.targetY += pose.y * focus
  frame.pitch += pose.pitch * focus
  frame.yaw += (pose.yaw + 0.285 * Math.sin(0.415 * orbitTime)) * focus
  frame.distance *= 1 - (queries.portrait.matches ? 0.24 : 0.298) * frame.close
  const color = graphite ? !showGrid : light > 0.5
  const title = color ? 'View wireframe' : graphite ? 'View solid shading' : 'Render in color'
  if (display.title !== title) {
    finishLabel.textContent = color ? 'Wireframe' : graphite ? 'Solid' : 'Render'
    display.classList.toggle('is-color', color)
    display.setAttribute('aria-label', title)
    display.title = title
  }
  passages.forEach((passage, i) => {
    const opacity = frame.copy[i]
    if (passage.style.opacity === String(opacity)) return
    passage.inert = opacity < 0.3
    passage.style.opacity = String(opacity)
    const dx = reduced || inspecting ? 0 : (p > lastStop ? 36 : -36) * (1 - opacity)
    passage.style.transform = 'translate3d(' + dx + 'px,-50%,0)'
  })
  if (!reduced) time += delta
  const parallax = reduced ? 0 : 1
  // Keep the comparison eye stationary while swapping the reference.
  if (!(showingSource && inspecting) && !menu.open) {
    tiltX = follow(tiltX, mouseX, 11)
    tiltY = follow(tiltY, mouseY, 11)
  }
  if (!inspecting) angleTarget = angle = 0
  if (pointer < 0 && frame.inspection && Math.abs(angleTarget) > Math.PI) {
    const fullTurns = 2 * Math.PI * Math.round(angleTarget / (2 * Math.PI))
    angleTarget -= fullTurns
    angle -= fullTurns
  }
  angle = follow(angle, angleTarget, 18)
  try {
    if (!reduced && engine.measure(delta)) updatePower()
    engine.orbit(angle)
    engine.draw(
      frame,
      light,
      time,
      tiltX * parallax,
      tiltY * parallax,
      menu.open ? 0 : frame.copy[0],
      p,
      tiltX * parallax,
      reduced ? 0 : tiltY,
    )
  } catch (error) {
    fallback(error)
    return
  }
  if (!body.classList.contains('ready')) body.classList.add('ready')
  // The unpainted geometry is a pure function of the scroll position
  // and pointer. Once stationary, leave the last frame on the canvas.
  const still = trace === 1 && tiltX === mouseX && tiltY === mouseY
  if (!reduced && !still) wake()
  else last = 0
}

function showText() {
  if (cycle) cancelAnimationFrame(cycle)
  pointer = -1
  cycle = 0
  if (menu.open) menu.close()
  if (audit.open) audit.close()
  if (scenes.open) scenes.close()
  if (workflow.open) workflow.close()
  body.classList.remove('playing', 'ready', 'inspecting', 'orbiting')
  for (const passage of passages) {
    passage.inert = false
    passage.style.removeProperty('opacity')
    passage.style.removeProperty('transform')
  }
  if (inspecting) passages[1].scrollIntoView({ block: 'center' })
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
    $('.loader output').textContent = String(Math.min(100, Math.round((++loaded / 12) * 100))) + '%'
  }
  const [module, library] = await Promise.all([
    import('./scene/theatre.ts').then((m) => {
      progress()
      return m
    }),
    loadGeometry(progress),
  ])
  engine = new module.Theatre(stage, library, wake)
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
    body.classList.toggle('inspecting', inspecting)
    body.classList.toggle('touring', !inspecting && activeStop > 0 && activeStop < loopEnd)
    scrollTo(0, current * scrollRange())
    suspended = false
    resize()
  })
  light = 1
  updatePower()
  progress()
  // resize() schedules the first frame. Keep exactly one frame in flight.
  resize()
}

start().catch(fallback)
