import {
  DoubleSide,
  DepthTexture,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'
import { mix, ramp } from '../timeline.ts'
import { topology, traceAt, sweepAt } from './arc.ts'
import surfaceVertex from './glsl/turn.vert?raw'
import surfaceFragment from './glsl/turn.frag?raw'
import flatVertex from './glsl/post.vert?raw'
import develop from './glsl/journey.frag?raw'

export type Exposure = {
  camera: PerspectiveCamera
  distance: number
  depth?: DepthTexture | null
  center?: [number, number, number]
}

const iris = [0, 0.008, 0.006, 0.006, 0.007, 0.008, 0.118, 0.013, 0.008]
function target() {
  const layer = new WebGLRenderTarget(1, 1)
  layer.depthTexture = new DepthTexture(1, 1)
  return layer
}

export class Crossing {
  source = target()
  destination = target()
  private lens = new PerspectiveCamera(45, 1, 0.01, 8)
  private screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private stage = new Scene()
  private primed = false
  private uniforms = {
    uA: { value: this.source.texture },
    uB: { value: this.destination.texture },
    uDepthA: { value: this.source.depthTexture! },
    uDepthB: { value: this.destination.depthTexture! },
    uLensA: { value: new Vector2() },
    uLensB: { value: new Vector2() },
    uIris: { value: new Vector2() },
    uTexel: { value: new Vector2() },
    uStep: { value: 0 },
    uTrace: { value: 0 },
    uSweep: { value: 0 },
    uArc: { value: 0 },
    uJoin: { value: 0 },
    uAspect: { value: 1 },
    uRegister: { value: new Vector3() },
    uPair: { value: 0 },
    uLow: { value: false },
  }
  private anchorA = new Vector3()
  private anchorB = new Vector3()
  private band = new Mesh(
    topology(208, 84),
    new ShaderMaterial({
      uniforms: this.uniforms,
      side: DoubleSide,
      vertexShader: surfaceVertex,
      fragmentShader: surfaceFragment.replace('#include <develop>', develop),
    }),
  )
  private flat = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: flatVertex,
      fragmentShader:
        develop + '\nvarying vec2 coord;\nvoid main(){gl_FragColor=vec4(develop(uA,coord,uIris.x),1.);}',
      depthTest: false,
      depthWrite: false,
    }),
  )
  constructor() {
    this.flat.frustumCulled = this.band.frustumCulled = false
    this.stage.add(this.flat, this.band)
  }
  prime(renderer: WebGLRenderer) {
    if (this.primed) return
    this.primed = true
    void renderer.compileAsync(this.stage, this.lens)
  }
  size(w: number, h: number, low: boolean, between: boolean) {
    this.uniforms.uLow.value = low
    this.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.source.setSize(w, h)
    if (between) this.destination.setSize(w, h)
  }
  resolve(renderer: WebGLRenderer, index: number) {
    this.uniforms.uIris.value.set(iris[index], 0)
    this.band.visible = false
    this.flat.visible = true
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.screen)
  }
  draw(renderer: WebGLRenderer, from: Exposure, to: Exposure, q: number, step: number) {
    const u = this.uniforms
    const aspect = this.source.width / this.source.height
    // A common viewing angle makes a degree of pan mean the same thing
    // for the tiny ravine telephoto lens and the wide interior.
    const arc = mix(0.92, 1.412, ramp(0.42, 1.6, aspect))
    const turn = sweepAt(q)
    let join = [0.51, 0.57, 0.56, 0.55, 0.47, 0.54, 0.51, 0.57][step]
    // Align the two wide camera frusta at their common hanging light.
    // Neither camera moves closer or changes its framing to do this.
    if (step === 0 && to.center) {
      const k = Math.tan(0.5 * arc)
      const a = this.anchorA.set(0, 0, 0).project(from.camera)
      const b = this.anchorB.fromArray(to.center).project(to.camera)
      const bearing = Math.atan(a.x * k) / arc
      join = Math.min(0.72, Math.max(0.28, bearing - Math.atan(b.x * k) / arc))
      const y = 0.5 * (a.y + b.y)
      u.uRegister.value.set(
        0.5 + bearing,
        y,
        Math.min(0.22, Math.max(-0.22, (0.5 * (a.y - b.y)) / Math.max(0.2, 1 - y * y))),
      )
    } else {
      u.uRegister.value.set(0.5 + 0.5 * join, 0.0, 0)
    }
    const angle = turn * join * arc
    u.uArc.value = arc
    u.uJoin.value = join
    u.uAspect.value = aspect
    u.uSweep.value = turn
    u.uStep.value = q
    u.uTrace.value = traceAt(q)
    u.uPair.value = step
    u.uIris.value.set(iris[step], iris[step + 1])
    u.uDepthA.value = from.depth ?? this.source.depthTexture!
    u.uDepthB.value = to.depth ?? this.destination.depthTexture!
    // Recover metres on each of the two camera rays from the exact
    // projection matrix, including Blender's shifted film gate.
    for (const [shot, lens] of [
      [from, u.uLensA],
      [to, u.uLensB],
    ] as const) {
      const p = shot.camera.projectionMatrix.elements
      lens.value.set(-p[14] / (2 * shot.distance), -(p[10] + 1) * 0.5)
    }
    this.lens.aspect = aspect
    this.lens.fov = (2 * Math.atan(Math.tan(arc * 0.5) / aspect) * 180) / Math.PI
    this.lens.updateProjectionMatrix()
    this.lens.rotation.y = -angle
    this.band.visible = true
    this.flat.visible = false
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.lens)
  }
}
