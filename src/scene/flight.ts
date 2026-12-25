import type { WebGLRenderer, WebGLRenderTarget } from 'three'
import { lastStop, route } from '../tour.ts'
import { loadView, type GalleryView } from './view.ts'
import { Crossing, type Exposure } from './transition.ts'
import { traceAt } from './arc.ts'
export type FlightFrame = {
  position: number
  time: number
  pointerX: number
  pointerY: number
  light: number
}
type Opening = (output: WebGLRenderTarget | null, wire: number) => Exposure
type Detail = { view: GalleryView; quality: 'preview' | 'compact' | 'large'; failed?: boolean }
const routeId = (index: number) => route[index]

export class Flight {
  private views = new Map<number, Detail>()
  private loading = new Set<number>()
  private failed = new Set<number>()
  private center = -1
  private crossing = new Crossing()
  private compiled = new WeakSet<GalleryView>()
  private wake: () => void
  private status = document.querySelector<HTMLOutputElement>('#travel-status')!
  private lastFrame = 0
  private loadingSince = 0
  private compact: boolean
  private low = false
  constructor(compact: boolean, wake: () => void) {
    this.wake = wake
    this.compact = compact
  }
  private async load(index: number) {
    if (
      index < 1 ||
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
    if (Math.abs(p - Math.round(p)) > 0.125) return
    this.crossing.prime(renderer)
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
    for (const [i, detail] of this.views) {
      if (Math.abs(i - index) > 1) {
        detail.view.dispose()
        this.views.delete(i)
      }
    }
    for (const i of [index, index + 1, index - 1]) void this.load(i)
  }
  buffered(index: number) {
    return index === 0 || this.views.has(index)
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
    const index = Math.round(p)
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
      return 0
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
  draw(renderer: WebGLRenderer, f: FlightFrame, opening: Opening) {
    const { position: p, time, pointerX: x, pointerY: y, light } = f
    const a = Math.floor(p),
      b = Math.ceil(p)
    const { width, height } = renderer.domElement
    const aspect = width / height
    const q = p - a
    const trace = traceAt(q)
    const wire = 1 - light * (1 - trace)
    if (p === 0) {
      opening(null, wire)
      return
    }
    const resolution = Math.min(1, Math.sqrt((this.low ? 921600 : 2700000) / (width * height)))
    const cross = this.crossing
    cross.size(Math.round(width * resolution), Math.round(height * resolution), this.low, a !== b)
    const shot = (i: number, target: WebGLRenderTarget): Exposure => {
      if (i === 0) return opening(target, wire)
      const view = this.views.get(i)!.view
      const drift = (p - i) * 0.72
      const distance = view.place({ aspect, x: x + drift, y, time }, wire, this.low)
      renderer.setRenderTarget(target)
      renderer.render(view.group, view.camera)
      return { camera: view.camera, distance, center: view.subject.center }
    }
    const from = shot(a, cross.source)
    if (a === b) cross.resolve(renderer, a)
    else cross.draw(renderer, from, shot(b, cross.destination), q, a)
  }
}
