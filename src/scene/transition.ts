import {
  BufferGeometry,
  DoubleSide,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import morphVertex from './glsl/morph.vert?raw'
import morphFragment from './glsl/morph.frag?raw'
import flatVertex from './glsl/post.vert?raw'
import lightFragment from './glsl/journey.frag?raw'
export type Eye = { camera: PerspectiveCamera; distance: number; model?: Matrix4 }

// Coefficients of the off-axis frustum, for lighting in camera metres.
// Keep the centre shift on portrait screens and on the opening lamp.
function setFrustum(value: Vector4, eye: Eye) {
  const p = eye.camera.projectionMatrix.elements
  value.set(1 / p[0], 1 / p[5], p[8] / p[0], p[9] / p[5])
}

// The background goes through the lens separately. During a handoff each
// scene omits its subject, and just one interpolated silhouette is in focus.
const iris = [0, 0, 0.008, 0.006, 0.006, 0.007, 0.008, 0.118, 0.013, 0.008]
const film = () => new WebGLRenderTarget(1, 1, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter })
export class Crossing {
  from = film()
  to = film()
  source = new WebGLRenderTarget(1, 1)
  destination = new WebGLRenderTarget(1, 1)
  private stage = new Scene()
  private lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private primed = false
  private uniforms = {
    uBackgroundA: { value: this.from.texture },
    uBackgroundB: { value: this.to.texture },
    uFrom: { value: this.source.texture },
    uTo: { value: this.destination.texture },
    uLeft: { value: new Matrix4() },
    uRight: { value: new Matrix4() },
    uLensA: { value: new Vector4() },
    uLensB: { value: new Vector4() },
    uSingle: { value: false },
    uLow: { value: false },
    uIris: { value: new Vector2() },
    uTexel: { value: new Vector2() },
    uScale: { value: new Vector2() },
    uStep: { value: 0 },
    uPair: { value: 1 },
    uRack: { value: 0 },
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
        fragmentShader: lightFragment,
        depthTest: false,
        depthWrite: false,
      }),
    )
    this.mesh.frustumCulled = ambient.frustumCulled = false
    this.stage.add(ambient, this.mesh)
  }
  prime(renderer: WebGLRenderer, loft: BufferGeometry) {
    if (this.primed) return
    this.primed = true
    this.mesh.geometry = loft
    void renderer.compileAsync(this.stage, this.lens)
  }
  release() {
    for (const target of [this.from, this.to, this.source, this.destination]) target.setSize(1, 1)
  }
  size(w: number, h: number, crossing: boolean, low: boolean) {
    this.uniforms.uLow.value = low
    this.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.from.setSize(w, h)
    if (crossing) {
      this.source.setSize(w, h)
      this.destination.setSize(w, h)
      this.to.setSize(w, h)
    }
  }
  resolve(renderer: WebGLRenderer, step: number) {
    this.uniforms.uSingle.value = true
    this.uniforms.uIris.value.set(iris[step], 0)
    this.mesh.visible = false
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.lens)
  }
  draw(
    renderer: WebGLRenderer,
    from: Eye,
    to: Eye,
    geo: BufferGeometry,
    t: number,
    step: number,
    rack: number,
  ) {
    const u = this.uniforms
    u.uLeft.value.multiplyMatrices(from.camera.projectionMatrix, from.camera.matrixWorldInverse)
    u.uRight.value.multiplyMatrices(to.camera.projectionMatrix, to.camera.matrixWorldInverse)
    if (from.model) u.uLeft.value.multiply(from.model)
    if (to.model) u.uRight.value.multiply(to.model)
    setFrustum(u.uLensA.value, from)
    setFrustum(u.uLensB.value, to)
    u.uScale.value.set(1 / from.distance, 1 / to.distance)
    u.uSingle.value = false
    u.uIris.value.set(iris[step], iris[step + 1])
    u.uStep.value = t
    u.uPair.value = step
    u.uRack.value = rack
    this.mesh.visible = t > 0.039 && t < 0.961
    this.mesh.geometry = geo
    renderer.setRenderTarget(null)
    renderer.render(this.stage, this.lens)
  }
}
