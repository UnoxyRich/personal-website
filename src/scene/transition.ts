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
import { type Garden, type Pose, type Transport } from './morph/pair.ts'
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
    uA: { value: this.source.texture },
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
        develop + '\nvarying vec2 coord;\nvoid main(){gl_FragColor=vec4(develop(uA,coord,uIris),1.);}',
      depthTest: false,
      depthWrite: false,
    }),
  )
  private graphite = {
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
type Job = { order: number; mesh?: EvolvingMesh }
export class Crossing {
  private jobs = new Map<number, Job>()
  private worker = new Worker(new URL('./morph/worker.ts', import.meta.url), { type: 'module' })
  private sequence = 0
  private aspect = 0
  constructor(wake: () => void) {
    this.worker.onmessage = (ev: MessageEvent<{ order: number; data: Transport }>) => {
      for (const job of this.jobs.values()) {
        if (job.order !== ev.data.order) continue
        job.mesh = new EvolvingMesh(ev.data.data)
        wake()
        break
      }
    }
  }
  keep(center: number, aspect: number) {
    const changed = Math.abs(this.aspect - aspect) > 0.09
    if (changed) this.aspect = aspect
    for (const [index, job] of this.jobs) {
      if (changed || index < center - 1 || index > center) {
        job.mesh?.dispose()
        this.jobs.delete(index)
      }
    }
  }
  has(index: number) {
    return this.jobs.has(index)
  }
  mesh(index: number) {
    return this.jobs.get(index)?.mesh
  }
  plan(i: number, a: Garden, b: Garden, start: Pose, end: Pose, aspect: number) {
    const order = ++this.sequence
    this.jobs.set(i, { order })
    const arc = fieldOfView(aspect),
      turn = spanOf(i, aspect)
    this.worker.postMessage({ order, pair: { a, b, start, end, aspect, arc, turn } })
  }
}
