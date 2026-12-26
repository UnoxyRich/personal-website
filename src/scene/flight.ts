import type { WebGLRenderer, WebGLRenderTarget } from 'three'
import { lastStop, loopEnd, route } from '../tour.ts'
import { loadView, type GalleryView } from './view.ts'
import { Crossing, Print } from './transition.ts'
import { pose, openingGarden, neutralCamera } from './morph/garden.ts'
import { bodyAt, traceAt, lead } from './arc.ts'
import type { Garden, Pose } from './morph/pair.ts'
import type { Library } from './geometry.ts'

export type FlightFrame = {
  position: number
  time: number
  pointerX: number
  pointerY: number
  light: number
}
type Opening = (wire: number, output: WebGLRenderTarget | null | false) => Pose
type Detail = { view: GalleryView; quality: 'preview' | 'compact' | 'large'; failed?: boolean }
const routeId = (index: number) => route[index % loopEnd]

export class Flight {
  private views = new Map<number, Detail>()
  private loading = new Set<number>()
  private failed = new Set<number>()
  private center = -1
  private crossing: Crossing
  private print = new Print()
  private first: Garden
  private gate: Library['lantern']['view']
  private compiled = new WeakSet<GalleryView>()
  private wake: () => void
  private status = document.querySelector<HTMLOutputElement>('#travel-status')!
  private lastFrame = 0
  private loadingSince = 0
  private compact: boolean
  private low = false
  constructor(lib: Library, wake: () => void) {
    this.wake = wake
    this.compact = lib.compact
    this.crossing = new Crossing(wake)
    this.first = openingGarden(lib)
    this.gate = lib.lantern.view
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

    for (const [i, item] of this.views) {
      if (Math.abs(i - p) < 0.87) continue
      const view = item.view
      if (!this.compiled.has(view)) {
        this.compiled.add(view)
        // Match the offscreen output mode so the warmed program is
        // the same one used as the material loses its colour.
        const output = renderer.getRenderTarget()
        renderer.setRenderTarget(this.print.source)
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
    return index === 0 || index === loopEnd || this.views.has(index)
  }
  ready(from: number, to: number) {
    if (!this.buffered(to)) return false
    if (from === to || Math.abs(from - to) > 1.001) return true
    return !!this.crossing.mesh(Math.floor(Math.min(from, to)))
  }
  retry() {
    // A new navigation gesture is an explicit retry. Never spin up
    // requests every frame when the next asset is unavailable.
    this.crossing.retry()
    this.failed.clear()
    this.loadingSince = 0
    this.message('')
  }
  // Hold on the last live scene on slow networks. Never show an empty canvas.
  prepare(p: number, low: boolean, hold?: number) {
    this.low = low
    const index = Math.min(lastStop, Math.round(p))
    if (index !== this.center) this.manage(index)
    this.lastFrame = p
    for (const [i, item] of this.views) this.resolution(item, i)
    const a = Math.floor(p),
      b = Math.ceil(p)
    const missing = [a, b].find((i) => !this.buffered(i))
    const waiting = missing ?? hold
    if (waiting !== undefined) {
      void this.load(waiting)
      if (!this.loadingSince) this.loadingSince = performance.now()
      if (this.failed.has(waiting) || this.crossing.failed(Math.min(Math.floor(p), waiting)))
        this.message('Unable to load scene ' + routeId(waiting) + '. Scroll again to retry.')
      else if (this.buffered(waiting)) {
        this.message(performance.now() - this.loadingSince > 850 ? 'Preparing geometry…' : '')
      } else if (performance.now() - this.loadingSince > 300)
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
    const aspect = width / height,
      q = p - a
    const wire = 1 - light
    const print = this.print
    const shot = (index: number, render = false) => {
      if (index === 0 || index === loopEnd)
        return opening(wire, render ? (p === 0 ? null : print.source) : false)
      const view = this.views.get(index)!.view
      const drift = (p - index) * 0.72
      const distance = view.place({ aspect, x: x + drift, y, time }, wire, this.low)
      lead(view.camera, p - index)
      if (render) {
        renderer.setRenderTarget(print.source)
        renderer.render(view.group, view.camera)
      }
      return pose(view.camera, distance)
    }
    const garden = (i: number): Garden => {
      if (!i || i === loopEnd) return this.first
      const view = this.views.get(i)!.view
      return { id: routeId(i), solids: view.shapes, leaves: view.plants }
    }
    const neutral = (i: number) =>
      neutralCamera(
        this.gate,
        aspect,
        i && i !== loopEnd ? { id: routeId(i), frame: this.views.get(i)!.view.frame } : undefined,
      )
    const crossing = this.crossing
    crossing.keep(this.center, aspect, a !== b)
    for (const i of [a, this.center - 1, this.center]) {
      if (i < 0 || i > lastStop || crossing.has(i) || !this.buffered(i) || !this.buffered(i + 1)) continue
      crossing.plan(i, garden(i), garden(i + 1), neutral(i), neutral(i + 1), aspect)
    }
    if (p === 0) {
      shot(0, true)
      return
    }
    const scale = Math.min(1, Math.sqrt((this.low ? 921600 : 2700000) / (width * height)))
    const w = Math.round(width * scale),
      h = Math.round(height * scale)
    print.size(w, h, this.low)
    const mesh = crossing.mesh(a)
    const trace = mesh ? traceAt(q) : 0
    const live = q > 0.5 ? b : a
    // Only one camera may ever provide pigment. During the turn both
    // native renderers are idle and the mesh is the only geometry pass.
    if (trace > 0 && mesh) {
      const first = shot(a, trace < 1 && live === a)
      const last = shot(b, trace < 1 && live === b)
      print.surface.setSize(w, h)
      renderer.setRenderTarget(print.surface)
      mesh.draw(renderer, first, last, aspect, bodyAt(q), a, time, this.low)
    } else shot(live, true)
    print.resolve(renderer, live % loopEnd, trace)
  }
}
