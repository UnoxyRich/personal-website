import type { BufferGeometry, WebGLRenderer, WebGLRenderTarget } from 'three'
import { clamp, ramp } from '../timeline.ts'
import { lastStop, route } from '../tour.ts'
import { loadView, type GalleryView } from './view.ts'
import { Crossing, type Eye } from './transition.ts'
import { correspond } from './correspondence.ts'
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
type Detail = { view: GalleryView; quality: 'preview' | 'compact' | 'large'; failed?: boolean }
const routeId = (index: number) => route[index - 1]

export class Flight {
  private views = new Map<number, Detail>()
  private loading = new Set<number>()
  private failed = new Set<number>()
  private center = -1
  private links = new Map<number, BufferGeometry>()
  private crossing = new Crossing()
  private compiled = new WeakSet<GalleryView>()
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
      const item: Detail = { view, quality: 'preview' }
      this.views.set(index, item)
      if (index === 2 && !this.links.has(1))
        this.links.set(1, matchProfiles(this.source, view.shapes.find((s) => s.name === view.subject.name)!))
      for (const i of [index - 1, index]) {
        const a = this.views.get(i),
          b = this.views.get(i + 1)
        if (a && b && !this.links.has(i)) this.links.set(i, correspond(a.view.subject, b.view.subject))
      }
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
    const compact = this.compact || this.low
    const needed = Math.abs(this.lastFrame - index) < (compact ? 1.05 : 1.46)
    const quality = needed ? (compact ? 'compact' : 'large') : 'preview'
    if (item.quality === quality || item.failed) return
    item.quality = quality
    if (needed)
      void item.view
        .focus(compact)
        .then(this.wake)
        .catch(() => {
          // Do not retry 60 times a second on a lost connection. Keep the
          // working preview until the shot is loaded again.
          item.failed = true
          this.wake()
        })
    else item.view.blur()
  }
  prime(renderer: WebGLRenderer, p: number) {
    // One GPU upload per frame while the next shot is still outside
    // the active frustum. Never allocate every map on the first draw.
    if (Math.abs(p - Math.round(p)) > 0.125 || p < 0.82) return
    for (const loft of this.links.values()) {
      this.crossing.prime(renderer, loft)
      break
    }
    for (const [i, item] of this.views) {
      if (Math.abs(i - p) < 0.87) continue
      const view = item.view
      if (!this.compiled.has(view)) {
        this.compiled.add(view)
        // Match the offscreen output mode so the warmed program is
        // the same one used in the two-camera depth pass.
        const output = renderer.getRenderTarget()
        renderer.setRenderTarget(this.crossing.source)
        void renderer.compileAsync(view.group, view.camera)
        renderer.setRenderTarget(output)
        return
      }
      if (item.view.prime(renderer)) break
    }
  }
  private manage(index: number) {
    this.center = index
    if (index === 0) this.crossing.release()
    for (const [i, geo] of this.links) {
      if (i > 1 && (i < index - 1 || i > index)) {
        geo.dispose()
        this.links.delete(i)
      }
    }
    for (const [i, detail] of this.views) {
      if (Math.abs(i - index) > 1) {
        detail.view.dispose()
        this.views.delete(i)
      }
    }
    for (const i of [index, index + 1, index - 1]) void this.load(i)
  }
  buffered(index: number) {
    return index <= 1 || this.views.has(index)
  }
  retry() {
    // A new navigation gesture is an explicit retry. Never spin up
    // requests every frame when the next asset is unavailable.
    this.failed.clear()
    this.loadingSince = 0
    this.message('')
  }
  // Hold on the last live scene on slow networks. Never show an empty canvas.
  prepare(p: number, low: boolean, hold = 0) {
    this.low = low
    const index = Math.max(1, Math.round(p))
    if (p < 0.24) {
      if (this.center !== 0) this.manage(0)
      this.lastFrame = 1
      this.message('')
      return p
    }
    if (index !== this.center) this.manage(index)
    this.lastFrame = p
    for (const [i, item] of this.views) this.resolution(item, i)
    const a = Math.floor(p),
      b = Math.ceil(p)
    const missing = [a, b].find((i) => !this.buffered(i))
    const waiting = missing || hold
    if (waiting) {
      void this.load(waiting)
      if (!this.loadingSince) this.loadingSince = performance.now()
      if (this.failed.has(waiting))
        this.message('Unable to load scene ' + routeId(waiting) + '. Scroll again to retry.')
      else if (performance.now() - this.loadingSince > 300)
        this.message('Loading scene ' + routeId(waiting) + '…')
      if (!missing) return p
      for (const i of [a, b, this.center - 1, this.center + 1]) if (this.buffered(i)) return i
      return 1
    }
    this.loadingSince = 0
    this.message('')
    return p
  }
  private message(value: string) {
    if (this.status.textContent !== value) this.status.textContent = value
  }
  stats(index: number) {
    const view = this.views.get(index)?.view
    if (!view) return undefined
    if (view.foliage)
      return {
        label: 'Maple leaves',
        range: [view.foliage.before, this.low ? view.foliage.low : view.foliage.after],
      }
    return { label: 'Solid meshes', range: [view.before, view.after] }
  }
  draw(renderer: WebGLRenderer, f: FlightFrame, original: RenderLamp) {
    const { position: p, time, pointerX: x, pointerY: y, light } = f
    const a = Math.floor(p),
      b = Math.ceil(p)
    const { width, height } = renderer.domElement
    const aspect = width / height
    const s = a === 1 ? clamp((p - a - 0.128) / 0.744) : clamp((p - a - 0.196) / 0.608)
    const q = s * 0.81 + 0.19 * ramp(0, 1, s)
    const cross = this.crossing
    const near = Math.min(p - a, b - p)
    const between = p - a > (a === 1 ? 0.128 : 0.034) && b - p > 0.034
    const rack = ramp(a === 1 && p - a < 0.5 ? 0.128 : 0.038, 0.42, near)
    if (!between && s === 0 && a === 1) {
      original(null)
      return
    }
    const resolution = Math.min(1, Math.sqrt((this.low ? 921600 : 2700000) / (width * height)))
    cross.size(Math.round(width * resolution), Math.round(height * resolution), between, this.low, rack, q)
    const shot = (i: number, target: WebGLRenderTarget | null, solo?: WebGLRenderTarget): Eye => {
      if (i === 1) return original(target, solo)
      const view = this.views.get(i)!.view
      const distance = view.place({ aspect, phase: p - i, x, y, time }, 1 - light, this.low, !!solo)
      if (solo) view.separate(true)
      if (target) {
        renderer.setRenderTarget(target)
        renderer.render(view.group, solo ? view.garden : view.camera)
      }
      if (solo) {
        view.separate(false)
        view.isolate(true)
        renderer.setRenderTarget(solo)
        renderer.setClearColor(0, 0)
        renderer.render(view.focal, view.camera)
        renderer.setClearColor(0, 1)
        view.isolate(false)
      }
      return { camera: view.camera, distance, model: view.focal.matrixWorld }
    }
    if (!between) {
      const hold = s === 0 ? a : b
      shot(hold, cross.source)
      cross.resolve(renderer, hold)
      return
    }
    // Before the first vertex leaves its source, the destination contributes
    // nothing. The environment has an even shorter exposure than its subject.
    const left = q < 0.82 ? shot(a, q < 0.644 ? cross.from : null, cross.source) : undefined
    const right = q > 0.18 ? shot(b, q > 0.356 ? cross.to : null, cross.destination) : undefined
    cross.draw(renderer, left ?? right!, right ?? left!, this.links.get(a)!, q, a, rack)
  }
}
