import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
} from 'three'
import type { Theatre } from './theatre.ts'
import { unpackImport } from './imported.ts'
import { read } from './geometry.ts'
import vertexShader from './glsl/inspection.vert?raw'
import fragmentShader from './glsl/inspection.frag?raw'

const editors = {
  blender: { name: 'Blender', check: 'We reimported both FBX files and checked every triangle.' },
  unreal: { name: 'Unreal Engine', check: 'We checked all three sections of the static mesh at LOD 0.' },
  unity: { name: 'Unity', check: 'We checked vertex positions and indices in all three submeshes.' },
}
type Editor = keyof typeof editors
type Model = 'source' | 'optimized'
type Result = {
  name: string
  version: string
  source: { triangles: number }
  optimized: { triangles: number }
  average: number
  measurements: unknown[]
}

async function report(signal: AbortSignal): Promise<Result[]> {
  const response = await fetch(import.meta.env.BASE_URL + 'koyo/imports.json', { signal })
  if (!response.ok) throw Error('Import measurements unavailable')
  return (await response.json()).results
}

async function geometry(key: string, signal: AbortSignal) {
  const { position, material, count } = unpackImport(await read('imports/' + key, signal))
  signal.throwIfAborted()
  const finish = new Uint8Array(count * 3)
  for (let i = 0; i < count; i++) finish.fill(material[i], i * 3, i * 3 + 3)
  const shape = new BufferGeometry()
  shape.setAttribute('position', new BufferAttribute(position, 3))
  shape.setAttribute('finish', new BufferAttribute(finish, 1))
  return shape
}

export function openWorkflow(
  dialog: HTMLDialogElement,
  main: Theatre,
  reduced: () => boolean,
  initial?: string,
) {
  const get = (selector: string) => dialog.querySelector<HTMLElement>(selector)!
  const host = get('.editor-stage')
  const status = get('.editor-status')
  const version = get('#method-version')
  const detail = get('#method-detail')
  const buttons = dialog.querySelectorAll<HTMLButtonElement>('[data-editor],[data-geometry]')
  const gate = new AbortController()
  const { signal } = gate
  const { renderer, release, washi } = main.lendCanvas(host)
  renderer.setClearColor(0x090c12)
  const scene = new Scene()
  const camera = new PerspectiveCamera(31, 1, 0.01, 5)
  const ratio = { value: 1 }
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    uniforms: { uRatio: ratio, uWashi: washi },
  })
  const models = new Map<string, Promise<BufferGeometry>>()
  let checks: Promise<Result[]> | undefined
  let subject: Mesh<BufferGeometry, ShaderMaterial> | undefined
  let editor: Editor = initial === 'unity' || initial === 'unreal' ? initial : 'blender',
    variant: Model = 'optimized'
  let tick = 0,
    last = 0,
    serial = 0
  let yaw = 0.59,
    pitch = 0.18,
    heading = yaw,
    elevation = pitch
  let pointer = -1,
    startX = 0,
    startY = 0,
    startYaw = 0,
    startPitch = 0
  let baseYaw = yaw,
    basePitch = pitch
  const clampPitch = (p: number) => Math.max(-0.59, Math.min(0.72, p))
  const schedule = () => {
    if (!signal.aborted && !tick) tick = requestAnimationFrame(frame)
  }

  // Turn the camera, keeping the lamp centre locked. A static comparison
  // uses zero animation frames once the camera settles.
  function frame(now: number) {
    tick = 0
    if (!dialog.open || signal.aborted || !subject) return
    const delta = Math.min(0.05, (now - last) * 0.001)
    last = now
    const follow = reduced() || pointer >= 0 ? 1 : 1 - Math.exp(-16 * delta)
    yaw += (heading - yaw) * follow
    pitch += (elevation - pitch) * follow
    if (Math.abs(heading - yaw) + Math.abs(elevation - pitch) < 0.0001) {
      yaw = heading
      pitch = elevation
    } else schedule()
    const d = Math.max(0.982, 0.7 / camera.aspect)
    const target = 0.022
    camera.position.set(
      d * Math.sin(yaw) * Math.cos(pitch),
      target + d * Math.sin(pitch),
      d * Math.cos(yaw) * Math.cos(pitch),
    )
    camera.lookAt(0, target, 0)
    renderer.render(scene, camera)
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h || signal.aborted) return
    ratio.value = Math.min(
      2,
      Math.max(devicePixelRatio, 1.5),
      Math.sqrt((main.budget.low ? 921600 : 1900000) / (w * h)),
    )
    renderer.setSize(Math.floor(w * ratio.value), Math.floor(h * ratio.value), false)
    if (!subject) renderer.clear()
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    schedule()
  }
  async function select() {
    const id = ++serial
    const key = editor + '-' + variant
    for (const button of buttons)
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.editor === editor || button.dataset.geometry === variant),
      )
    const { name, check } = editors[editor]
    host.setAttribute('aria-busy', 'true')
    status.textContent = 'Loading ' + name + ' mesh…'
    if (!version.textContent?.startsWith(name + ' ')) {
      version.textContent = name
      detail.textContent = check
    }
    try {
      checks ??= report(signal).catch((error) => {
        checks = undefined
        throw error
      })
      if (!models.has(key))
        models.set(
          key,
          geometry(key, signal).catch((error) => {
            models.delete(key)
            throw error
          }),
        )
      const [results, shape] = await Promise.all([checks, models.get(key)!])
      if (signal.aborted || id !== serial || !dialog.open) return
      const result = results.find((r) => r.name === name)
      if (!result || shape.getAttribute('position').count !== result[variant].triangles * 3)
        throw Error('Mismatched editor asset')
      for (const model of ['source', 'optimized'] as const)
        get('[data-geometry="' + model + '"] span').textContent =
          result[model].triangles.toLocaleString('en-US')
      if (subject) subject.geometry = shape
      else {
        subject = new Mesh(shape, material)
        scene.add(subject)
      }
      version.textContent = name + ' ' + result.version
      detail.textContent =
        check +
        ' Mean silhouette overlap was ' +
        (100 * result.average).toFixed(2) +
        '% across ' +
        result.measurements.length +
        ' views.'
      const label = variant === 'source' ? 'Original' : 'Optimized'
      host.setAttribute('aria-label', label + ' lamp imported in ' + name + '. Use the arrow keys to rotate.')
      status.textContent = ''
      host.setAttribute('aria-busy', 'false')
      schedule()
    } catch {
      if (signal.aborted || id !== serial) return
      host.setAttribute('aria-busy', 'false')
      if (subject) {
        scene.remove(subject)
        subject = undefined
      }
      renderer.clear()
      host.setAttribute('aria-label', name + ' mesh unavailable')
      status.textContent = 'Mesh unavailable. Select ' + name + ' to retry.'
    }
  }

  for (const button of buttons)
    button.addEventListener(
      'click',
      () => {
        if (button.dataset.editor) editor = button.dataset.editor as Editor
        if (button.dataset.geometry) variant = button.dataset.geometry as Model
        void select()
      },
      { signal },
    )
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      pointer = e.pointerId
      host.setPointerCapture(pointer)
      startX = e.clientX
      startY = e.clientY
      startYaw = yaw
      startPitch = pitch
    },
    { signal },
  )
  host.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId === pointer) {
        baseYaw = heading = startYaw + ((startX - e.clientX) * 5.2) / host.clientWidth
        basePitch = elevation = clampPitch(startPitch + ((e.clientY - startY) * 1.32) / host.clientHeight)
      } else if (!reduced() && e.pointerType === 'mouse' && pointer === -1) {
        const rect = host.getBoundingClientRect()
        heading = baseYaw + ((e.clientX - rect.left) / rect.width - 0.5) * 1.22
        elevation = clampPitch(basePitch + ((e.clientY - rect.top) / rect.height - 0.5) * 0.47)
      } else return
      schedule()
    },
    { signal },
  )
  host.addEventListener(
    'lostpointercapture',
    (e) => {
      if (pointer === e.pointerId) pointer = -1
    },
    { signal },
  )
  host.addEventListener(
    'pointerleave',
    () => {
      if (pointer !== -1) return
      heading = baseYaw
      elevation = basePitch
      schedule()
    },
    { signal },
  )
  host.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') baseYaw += e.key === 'ArrowLeft' ? -0.25 : 0.25
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
        basePitch = clampPitch(basePitch + (e.key === 'ArrowUp' ? 0.12 : -0.12))
      else return
      heading = baseYaw
      elevation = basePitch
      e.preventDefault()
      schedule()
    },
    { signal },
  )
  const observer = new ResizeObserver(resize)
  dialog.addEventListener(
    'close',
    () => {
      gate.abort()
      version.textContent = ''
      detail.textContent = ''
      host.setAttribute('aria-busy', 'true')
      observer.disconnect()
      if (tick) cancelAnimationFrame(tick)
      for (const buffer of models.values())
        void buffer.then(
          (g) => g.dispose(),
          () => {},
        )
      material.dispose()
      release()
    },
    { once: true },
  )
  resize()
  observer.observe(host)
  void select()
}
