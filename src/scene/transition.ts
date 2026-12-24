import {
  BufferGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import trace from './glsl/trace.glsl?raw'
import morphVertex from './glsl/morph.vert?raw'
import morphFragment from './glsl/morph.frag?raw'
import flatVertex from './glsl/post.vert?raw'
import lightFragment from './glsl/journey.frag?raw'
export type Eye = { camera: PerspectiveCamera; distance: number }
// Both cameras use the same lens shader. A held shot draws only the
// active view and one resolve, with no second world or geometry overlay.
const iris = [0, 0, 0.008, 0.006, 0.006, 0.007, 0.008, 0.118, 0.013, 0.008]
export class Crossing {
  from = new WebGLRenderTarget(1, 1)
  to = new WebGLRenderTarget(1, 1)
  bronze = new WebGLRenderTarget(1, 1)
  paper = new WebGLRenderTarget(1, 1)
  private stage = new Scene()
  private lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private uniforms = {
    uBackgroundA: { value: this.from.texture },
    uBackgroundB: { value: this.to.texture },
    uFrom: { value: this.bronze.texture },
    uTo: { value: this.paper.texture },
    uLeft: { value: new Matrix4() },
    uRight: { value: new Matrix4() },
    uSingle: { value: false },
    uLow: { value: false },
    uIris: { value: new Vector2() },
    uTexel: { value: new Vector2() },
    uScale: { value: new Vector2() },
    uSweep: { value: new Vector2() },
    uStep: { value: 0 },
    uLamp: { value: false },
  }
  private mesh = new Mesh(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms: this.uniforms,
      side: DoubleSide,
      vertexShader: morphVertex,
      fragmentShader: morphFragment,
      transparent: true,
      forceSinglePass: true,
    }),
  )
  constructor() {
    const ambient = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: flatVertex,
        fragmentShader: lightFragment.replace('#include <trace>', trace),
        depthTest: false,
        depthWrite: false,
      }),
    )
    this.mesh.frustumCulled = ambient.frustumCulled = false
    this.stage.add(ambient, this.mesh)
  }
  prime(renderer: WebGLRenderer, loft: BufferGeometry) {
    if (this.mesh.geometry === loft) return
    this.mesh.geometry = loft
    void renderer.compileAsync(this.stage, this.lens)
  }
  releaseLamp() {
    this.bronze.setSize(1, 1)
    this.paper.setSize(1, 1)
  }
  size(w: number, h: number, first: boolean, low: boolean) {
    this.uniforms.uLow.value = low
    this.uniforms.uTexel.value.set(1 / w, 1 / h)
    if (first) {
      this.bronze.setSize(w, h)
      this.paper.setSize(w, h)
    }
    this.from.setSize(w, h)
    this.to.setSize(w, h)
  }
  resolve(renderer: WebGLRenderer, step: number) {
    this.uniforms.uSingle.value = true
    this.uniforms.uLamp.value = false
    this.uniforms.uIris.value.set(iris[step], 0)
    this.mesh.visible = false
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.lens)
  }
  direction(step: number) {
    // The plane enters from a different direction as the rail banks.
    const path = [
      [0, 0],
      [0, 0],
      [-0.457, 0.137],
      [0.246, 0.371],
      [-0.461, -0.131],
      [0.412, 0.103],
      [-0.136, 0.438],
      [0.43, -0.16],
      [0.347, 0.238],
    ]
    return this.uniforms.uSweep.value.fromArray(path[step])
  }
  draw(
    renderer: WebGLRenderer,
    from: Eye,
    to: Eye,
    geo: BufferGeometry | undefined,
    t: number,
    step: number,
  ) {
    const u = this.uniforms
    u.uLeft.value.multiplyMatrices(from.camera.projectionMatrix, from.camera.matrixWorldInverse)
    u.uRight.value.multiplyMatrices(to.camera.projectionMatrix, to.camera.matrixWorldInverse)
    u.uScale.value.set(1 / from.distance, 1 / to.distance)
    u.uSingle.value = false
    u.uIris.value.set(iris[step], iris[step + 1])
    u.uStep.value = t
    u.uLamp.value = step === 1
    this.mesh.visible = !!geo
    if (geo) this.mesh.geometry = geo
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.lens)
  }
}
