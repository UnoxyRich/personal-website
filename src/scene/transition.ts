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
  private near = film()
  private distantA = film()
  private distantB = film()
  from = this.near
  to = this.near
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
    uBackgroundScale: { value: 1 },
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
    for (const target of [this.near, this.distantA, this.distantB, this.source, this.destination])
      target.setSize(1, 1)
  }
  size(w: number, h: number, crossing: boolean, low: boolean, rack: number, t: number) {
    const u = this.uniforms
    u.uLow.value = low
    u.uTexel.value.set(1 / w, 1 / h)
    this.source.setSize(w, h)
    if (!crossing) {
      // A held shot only needs level zero. Reuse a full-size subject
      // buffer so we never rebuild an unused mip chain on every frame.
      u.uBackgroundA.value = this.source.texture
      return
    }
    this.destination.setSize(w, h)
    // Once the radius of confusion exceeds eight pixels, sample the two
    // gardens at a quarter of each dimension. The foreground stays sharp.
    // Only one garden is in focus at a time, so it shares a single buffer.
    const far = rack * h > 192 || (t > 0.35 && t < 0.65)
    if (far) {
      this.distantA.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
      this.distantB.setSize(this.distantA.width, this.distantA.height)
    } else this.near.setSize(w, h)
    this.from = far ? this.distantA : this.near
    this.to = far ? this.distantB : this.near
    u.uBackgroundA.value = this.from.texture
    u.uBackgroundB.value = this.to.texture
    u.uBackgroundScale.value = this.from.height / h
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
