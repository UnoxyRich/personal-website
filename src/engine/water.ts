import {
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three'
import screenVertex from './glsl/screen.vert?raw'

// The black lacquer table holds a thin sheet of water. A small height field runs
// on the GPU: pointer movement and falling leaves push it, and it spreads, reflects
// from the rim and settles.
export const WATER = -0.453
export const TABLE = { left: -1.66, right: 0.07, far: 2.7, near: 4.71 }
const COLUMNS = 224,
  ROWS = 256

const field = () =>
  new WebGLRenderTarget(COLUMNS, ROWS, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  })

export class Water {
  private now = field()
  private next = field()
  private slopes = field()
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private scene = new Scene()
  private drops: Vector4[] = Array.from({ length: 4 }, () => new Vector4(0, 0, 0, 0))
  private queue: Vector4[] = []
  private step: ShaderMaterial
  private slope: ShaderMaterial
  private carry = 0
  private quiet = 0
  readonly uniform = { value: this.slopes.texture }

  constructor() {
    this.slopes.texture.minFilter = this.slopes.texture.magFilter = LinearFilter
    this.step = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { uField: { value: null }, uDrops: { value: this.drops } },
      vertexShader: screenVertex,
      fragmentShader: `
        uniform highp sampler2D uField;
        uniform vec4 uDrops[4];
        in vec2 vScreen;
        out vec4 color;
        vec2 at(ivec2 p) { return texelFetch(uField, clamp(p, ivec2(0), textureSize(uField, 0) - 1), 0).rg; }
        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          vec2 c = at(p);
          float around = at(p + ivec2(1, 0)).r + at(p - ivec2(1, 0)).r + at(p + ivec2(0, 1)).r + at(p - ivec2(0, 1)).r;
          float corners = at(p + 1).r + at(p - 1).r + at(p + ivec2(1, -1)).r + at(p + ivec2(-1, 1)).r;
          float pull = around * .2 + corners * .05 - c.r;
          float speed = (c.g + pull * .52) * .9925;
          float height = (c.r + speed) * .9994;
          vec2 uv = vScreen * .5 + .5;
          for (int i = 0; i < 4; i++) {
            vec2 d = (uv - uDrops[i].xy) * vec2(1.73, 2.01);
            height += uDrops[i].z * exp(-dot(d, d) / (uDrops[i].w * uDrops[i].w));
          }
          color = vec4(height, speed, 0., 1.);
        }`,
    })
    this.slope = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { uField: { value: null } },
      vertexShader: screenVertex,
      fragmentShader: `
        uniform highp sampler2D uField;
        out vec4 color;
        float at(ivec2 p) { return texelFetch(uField, clamp(p, ivec2(0), textureSize(uField, 0) - 1), 0).r; }
        void main() {
          ivec2 p = ivec2(gl_FragCoord.xy);
          color = vec4(at(p + ivec2(1, 0)) - at(p - ivec2(1, 0)), at(p + ivec2(0, 1)) - at(p - ivec2(0, 1)), at(p), 1.);
        }`,
    })
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  // x and z are world metres on the table.
  touch(x: number, z: number, strength: number, size = 0.022) {
    const u = (x - TABLE.left) / (TABLE.right - TABLE.left),
      v = (TABLE.near - z) / (TABLE.near - TABLE.far)
    if (u < 0 || u > 1 || v < 0 || v > 1 || this.queue.length > 7) return
    this.queue.push(new Vector4(u, v, strength, size))
    this.quiet = 0
  }

  run(renderer: WebGLRenderer, camera: Camera, seconds: number) {
    this.quiet += seconds
    if (this.quiet > 9) return
    this.carry = Math.min(3, this.carry + seconds * 120)
    while (this.carry >= 1) {
      this.carry -= 1
      for (const slot of this.drops) slot.set(0, 0, 0, 1)
      this.queue.splice(0, 4).forEach((d, i) => this.drops[i].copy(d))
      this.quad.material = this.step
      this.step.uniforms.uField.value = this.now.texture
      renderer.setRenderTarget(this.next)
      renderer.render(this.scene, camera)
      ;[this.now, this.next] = [this.next, this.now]
    }
    this.quad.material = this.slope
    this.slope.uniforms.uField.value = this.now.texture
    renderer.setRenderTarget(this.slopes)
    renderer.render(this.scene, camera)
  }
  dispose() {
    for (const target of [this.now, this.next, this.slopes]) target.dispose()
  }
}

// Where a ray from the camera meets the water. Null when it misses the table.
export function meet(origin: Vector3, direction: Vector3, out: Vector2) {
  if (direction.y >= -1e-4) return null
  const t = (WATER - origin.y) / direction.y
  const x = origin.x + direction.x * t,
    z = origin.z + direction.z * t
  if (x < TABLE.left || x > TABLE.right || z < TABLE.far || z > TABLE.near) return null
  return out.set(x, z)
}
