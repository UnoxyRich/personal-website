import type { BufferGeometry, WebGLRenderer, WebGLRenderTarget } from 'three'
import { clamp, ramp } from '../timeline.ts'
import { lastStop, route } from '../tour.ts'
import { loadView, type GalleryView } from './view.ts'
import { Crossing, type Eye } from './transition.ts'
import { matchProfiles } from './profile.ts'
import type { Lantern } from './geometry.ts'

export type FlightFrame = {
  position: number
  time: number
  pointerX: number
  pointerY: number
  light: number
}
type RenderLamp = (output: WebGLRenderTarget | null, solo?: WebGLRenderTarget) => Eye
type Detail = { view: GalleryView; large: boolean }
const routeId = (index: number) => route[index - 1]

export class Flight {
  private views = new Map<number, Detail>()
  private loading = new Set<number>()
  private failed = new Set<number>()
  private center = 1
  private loft?: BufferGeometry
  private crossing = new Crossing()
  private source: Lantern
  private wake: () => void
  private status = document.querySelector<HTMLOutputElement>('#travel-status')!
  private lastFrame = 1
  private loadingSince = 0
  private compact: boolean
  private low = false
  constructor(lamp: Lantern, compact: boolean, wake: () => void) {
    this.source = lamp
    this.wake = wake
    this.compact = compact
  }
  private async load(index: number) {
    if (
      index < 2 ||
      index > lastStop ||
      this.loading.has(index) ||
      this.failed.has(index) ||
      this.views.has(index)
    )
      return
    this.loading.add(index)
    try {
      const view = await loadView(routeId(index))
      if (Math.abs(this.center - index) > 1) {
        view.dispose()
        return
      }
      const item = { view, large: false }
      this.views.set(index, item)
      if (index === 2 && !this.loft)
        this.loft = matchProfiles(this.source, view.shapes.find((s) => s.name === 'paper')!)
      this.resolution(item, index)
    } catch {
      this.failed.add(index)
    } finally {
      this.loading.delete(index)
      this.wake()
    }
  }
  private resolution(item: Detail, index: number) {
    // Retain the active shot and its two neighbours. Small devices keep
    // the lightest maps for neighbours until the camera starts to turn.
    const large = Math.abs(this.lastFrame - index) < (this.compact || this.low ? 0.95 : 1.46)
    if (large === item.large) return
    item.large = large
    if (large)
      void item.view
        .focus(this.compact || this.low)
        .then(this.wake)
        .catch(() => {
          item.large = false
        })
    else item.view.blur()
  }
  private manage(index: number) {
    this.center = index
    for (const [i, detail] of this.views) {
      if (Math.abs(i - index) > 1) {
        detail.view.dispose()
        this.views.delete(i)
      }
    }
    for (const i of [index, index + 1, index - 1]) void this.load(i)
  }
  // Hold on the last live scene on slow networks. Never show an empty canvas.
  prepare(p: number, low: boolean) {
    this.low = low
    const index = Math.round(p)
    if (p < 0.24) {
      if (this.center !== 0) this.manage(0)
      this.lastFrame = 1
      this.message('')
      return p
    }
    if (index !== this.center || (this.center === 1 && this.views.size === 0)) this.manage(index)
    this.lastFrame = p
    for (const [i, item] of this.views) this.resolution(item, i)
    const a = Math.floor(p),
      b = Math.ceil(p)
    const waiting = [a, b].find((i) => i > 1 && !this.views.has(i))
    if (waiting) {
      if (!this.loadingSince) this.loadingSince = performance.now()
      if (this.failed.has(waiting))
        this.message('Unable to load scene ' + routeId(waiting) + '. Return and try again.')
      else if (performance.now() - this.loadingSince > 300)
        this.message('Loading scene ' + routeId(waiting) + '…')
      for (const i of [a, b, this.center - 1, this.center + 1]) if (this.views.has(i)) return i
      return 1
    }
    this.loadingSince = 0
    this.message('')
    if (this.failed.size) this.failed.clear()
    return p
  }
  private message(value: string) {
    if (this.status.textContent !== value) this.status.textContent = value
  }
  stats(index: number) {
    const view = this.views.get(index)?.view
    if (!view) return undefined
    if (view.foliage) return { label: 'Maple leaves', range: [view.foliage.before, view.foliage.after] }
    return { label: 'Solid meshes', range: [view.before, view.after] }
  }
  draw(renderer: WebGLRenderer, f: FlightFrame, original: RenderLamp) {
    const { position: p, time, pointerX: x, pointerY: y, light } = f
    const a = Math.floor(p),
      b = Math.ceil(p)
    const { width, height } = renderer.domElement
    const aspect = width / height
    const s = clamp((p - a - 0.128) / 0.744)
    const q = s * 0.78 + 0.22 * ramp(0, 1, s)
    const cross = this.crossing
    const between = s > 0 && s < 1
    const shot = (i: number, target: WebGLRenderTarget | null) => {
      if (i === 1) return original(target, target ? this.crossing.bronze : undefined)
      const view = this.views.get(i)!.view
      const trace = target && between && a > 1
      const distance = view.place(
        { aspect, phase: p - i, x, y, time },
        1 - light,
        this.low,
        a === 1 && between,
      )
      if (trace) view.trace(this.crossing.direction(a), q, distance, target.width, target.height)
      const solo = a === 1 && between && target ? view.group.getObjectByName('paper') : undefined
      if (solo) solo.visible = false
      renderer.setRenderTarget(target)
      renderer.render(view.group, view.camera)
      if (solo) {
        solo.visible = true
        renderer.setRenderTarget(this.crossing.paper)
        renderer.setClearColor(0, 0)
        renderer.render(solo, view.camera)
        renderer.setClearColor(0, 1)
      }
      return { camera: view.camera, distance }
    }
    if (!between && s === 0 && a === 1) {
      original(null)
      return
    }
    const resolution = Math.min(1, Math.sqrt((this.low ? 921600 : 2700000) / (width * height)))
    cross.size(Math.round(width * resolution), Math.round(height * resolution), a === 1 && between, this.low)
    if (!between) {
      const hold = s === 0 ? a : b
      shot(hold, cross.from)
      cross.resolve(renderer, hold)
      return
    }
    const left = shot(a, cross.from)
    const right = shot(b, cross.to)
    cross.draw(renderer, left, right, a === 1 ? this.loft : undefined, q, a)
  }
}
