import {
  DepthTexture,
  OrthographicCamera,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { fieldOfView, spanOf } from './arc.ts'
import { EvolvingMesh } from './morph/mesh.ts'
import { type Garden, type Pair, type Pose, type Transport } from './morph/pair.ts'
import graphite from './glsl/graphite.frag?raw'
import flatVertex from './glsl/post.vert?raw'
import develop from './glsl/journey.frag?raw'

// Only the resting camera needs depth of field. There is exactly one
// offscreen colour buffer and it never feeds the morph program.
const iris = [0, 0.008, 0.006, 0.006, 0.007, 0.008, 0.118, 0.013, 0.008]
export class Print {
  readonly source = new WebGLRenderTarget(1, 1)
  readonly surface = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) })
  private screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private uniforms = {
    uMaterial: { value: this.source.texture },
    uIris: { value: 0 },
    uTexel: { value: new Vector2() },
    uLow: { value: false },
  }
  private flat = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: flatVertex,
      fragmentShader:
        develop + '\nvarying vec2 coord;\nvoid main(){gl_FragColor=vec4(develop(uMaterial,coord,uIris),1.);}',
      depthTest: false,
      depthWrite: false,
    }),
  )
  readonly grid = { value: true }
  private graphite = {
    uGrid: this.grid,
    uSurface: { value: this.surface.texture },
    uRelief: { value: this.surface.depthTexture },
    uTexel: this.uniforms.uTexel,
    uLow: this.uniforms.uLow,
  }
  private trace = { value: 0 }
  private shape = new Mesh(
    this.flat.geometry,
    new ShaderMaterial({
      vertexShader: flatVertex,
      fragmentShader: graphite,
      uniforms: this.graphite,
      depthTest: false,
      depthWrite: false,
    }),
  )
  private stationary = new Mesh(
    this.flat.geometry,
    new ShaderMaterial({
      vertexShader: flatVertex,
      fragmentShader: develop + graphite,
      defines: { PIGMENT: 1 },
      uniforms: { ...this.uniforms, ...this.graphite, uTrace: this.trace },
      depthTest: false,
      depthWrite: false,
    }),
  )
  private nextProgram = 0
  prime(renderer: WebGLRenderer) {
    const program = [this.stationary, this.shape, this.flat][this.nextProgram]
    if (!program) return false
    this.nextProgram++
    void renderer.compileAsync(program, this.screen)
    return true
  }
  size(w: number, h: number, low: boolean) {
    this.uniforms.uLow.value = low
    this.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.source.setSize(w, h)
  }
  resolve(renderer: WebGLRenderer, index: number, trace = 0) {
    this.uniforms.uIris.value = iris[index]
    renderer.setRenderTarget(null)
    this.trace.value = trace
    renderer.render(trace >= 1 ? this.shape : trace > 0 ? this.stationary : this.flat, this.screen)
  }
}
type Job = { order: number; pair: Pair; mesh?: EvolvingMesh; failed?: boolean }
type Answer = { order: number; data?: Transport }
export class Crossing {
  private jobs = new Map<number, Job>()
  private worker?: Worker
  private active?: Job
  private wake: () => void
  private sequence = 0
  private aspect = 0
  constructor(wake: () => void) {
    this.wake = wake
    // An embedded browser may disable workers. Use exactly the same mesh
    // builder there rather than losing a gesture to a missing worker.
    try {
      this.worker = new Worker(new URL('./morph/worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (ev: MessageEvent<Answer>) => this.finish(ev.data)
      this.worker.onerror = (event) => {
        event.preventDefault()
        this.worker?.terminate()
        this.worker = undefined
        this.active = undefined
        this.dispatch()
      }
    } catch {
      this.worker = undefined
    }
  }
  private finish({ order, data }: Answer) {
    const job = this.active
    if (!job || order !== job.order) return
    this.active = undefined
    if ([...this.jobs.values()].includes(job)) {
      if (data) job.mesh = new EvolvingMesh(data)
      else job.failed = true
      this.wake()
    }
    this.dispatch()
  }
  private dispatch() {
    if (this.active) return
    const job = [...this.jobs.values()].find((job) => !job.mesh && !job.failed)
    if (!job) return
    this.active = job
    const { order, pair } = job
    if (this.worker) this.worker.postMessage({ order, pair })
    else
      void import('./morph/pair.ts')
        .then(({ pairMeshes }) => this.finish({ order, data: pairMeshes(pair) }))
        .catch(() => this.finish({ order }))
  }
  keep(center: number, aspect: number) {
    // The playhead can rest anywhere. Refit even mid-turn on rotation,
    // ignoring subpixel aspect changes from the adaptive render scale.
    const changed = Math.abs(this.aspect - aspect) > 0.055
    if (changed) this.aspect = aspect
    for (const [index, job] of this.jobs) {
      if (changed || index < center - 1 || index > center) {
        job.mesh?.dispose()
        this.jobs.delete(index)
      }
    }
    // Dispatch just one job at a time, so fast seeks can discard obsolete
    // requests before large typed arrays are copied to the worker.
  }
  prime(renderer: WebGLRenderer, target: WebGLRenderTarget) {
    for (const { mesh } of this.jobs.values()) {
      if (!mesh || !mesh.pending) continue
      const before = renderer.getRenderTarget()
      renderer.setRenderTarget(target)
      try {
        if (mesh.prime(renderer)) return true
      } finally {
        renderer.setRenderTarget(before)
      }
    }
    return false
  }
  retry() {
    for (const [index, job] of this.jobs) if (job.failed) this.jobs.delete(index)
  }
  failed(index: number) {
    return this.jobs.get(index)?.failed
  }
  has(index: number) {
    return this.jobs.has(index)
  }
  mesh(index: number) {
    return this.jobs.get(index)?.mesh
  }
  plan(i: number, a: Garden, b: Garden, start: Pose, end: Pose, aspect: number) {
    const order = ++this.sequence
    const arc = fieldOfView(aspect),
      turn = spanOf(i, aspect)
    this.jobs.set(i, { order, pair: { a, b, start, end, aspect, arc, turn } })
    this.dispatch()
  }
}
