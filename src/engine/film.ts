import { GLSL3, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three'
import screenVertex from './glsl/screen.vert?raw'
import finalFragment from './glsl/final.frag?raw'

const LEVELS = 5
const target = (samples = 0, depth = false) =>
  new WebGLRenderTarget(8, 8, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth, samples })

// The picture is drawn into a high range buffer first. Bright paper and flames
// spill a little light, then the frame is graded and written to the page.
export class Film {
  readonly frame = target(4, true)
  readonly mirror = target(0, true)
  readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  readonly finish: ShaderMaterial
  private levels = Array.from({ length: LEVELS }, () => target())
  private ups = Array.from({ length: LEVELS - 1 }, () => target())
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private scene = new Scene()
  private down: ShaderMaterial
  private up: ShaderMaterial

  constructor() {
    const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
      new ShaderMaterial({ glslVersion: GLSL3, vertexShader: screenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })
    this.down = pass(
      `uniform sampler2D uSource; uniform vec2 uTexel; uniform float uFirst;
       in vec2 vScreen; out vec4 color;
       vec3 take(vec2 uv) {
         vec3 c = texture(uSource, uv).rgb;
         if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.62, 1.2, l); c = min(c, vec3(2.)); }
         return c;
       }
       void main() {
         vec2 uv = vScreen * .5 + .5, t = uTexel;
         vec3 c = take(uv) * 4. + take(uv + t) + take(uv - t) + take(uv + vec2(t.x, -t.y)) + take(uv + vec2(-t.x, t.y));
         color = vec4(c / 8., 1.);
       }`,
      { uSource: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } },
    )
    this.up = pass(
      `uniform sampler2D uSource; uniform sampler2D uUnder; uniform vec2 uTexel; uniform float uMix;
       in vec2 vScreen; out vec4 color;
       void main() {
         vec2 uv = vScreen * .5 + .5, t = uTexel;
         vec3 c = texture(uSource, uv + vec2(-t.x * 2., 0.)).rgb + texture(uSource, uv + vec2(t.x * 2., 0.)).rgb
                + texture(uSource, uv + vec2(0., t.y * 2.)).rgb + texture(uSource, uv - vec2(0., t.y * 2.)).rgb;
         c += 2. * (texture(uSource, uv + t).rgb + texture(uSource, uv - t).rgb + texture(uSource, uv + vec2(t.x, -t.y)).rgb + texture(uSource, uv + vec2(-t.x, t.y)).rgb);
         color = vec4(c / 12. * uMix + texture(uUnder, uv).rgb, 1.);
       }`,
      { uSource: { value: null }, uUnder: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 0.85 } },
    )
    this.finish = pass(finalFragment, {
      uFilm: { value: this.frame.texture },
      uBloom: { value: this.ups[0].texture },
      uSize: { value: new Vector2() },
      uScrim: { value: new Vector4() },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uVignette: { value: 0.3 },
      uSpill: { value: 0.3 },
    })
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  resize(width: number, height: number, samples: number) {
    if (this.frame.samples !== samples) {
      this.frame.dispose()
      this.frame.samples = samples
    }
    this.frame.setSize(width, height)
    this.mirror.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    let [w, h] = [width, height]
    this.levels.forEach((level, i) => {
      w = Math.max(2, Math.ceil(w / 2))
      h = Math.max(2, Math.ceil(h / 2))
      level.setSize(w, h)
      this.ups[i]?.setSize(w, h)
    })
    this.finish.uniforms.uSize.value.set(width, height)
  }

  private draw(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.quad.material = material
    renderer.setRenderTarget(to)
    renderer.render(this.scene, this.flat)
  }

  develop(renderer: WebGLRenderer, output: WebGLRenderTarget | null = null) {
    let source = this.frame
    const d = this.down.uniforms
    this.levels.forEach((level, i) => {
      d.uSource.value = source.texture
      d.uTexel.value.set(1 / source.width, 1 / source.height)
      d.uFirst.value = i === 0 ? 1 : 0
      this.draw(renderer, this.down, level)
      source = level
    })
    const u = this.up.uniforms
    for (let i = LEVELS - 2; i >= 0; i--) {
      u.uSource.value = source.texture
      u.uUnder.value = this.levels[i].texture
      u.uTexel.value.set(0.5 / source.width, 0.5 / source.height)
      this.draw(renderer, this.up, this.ups[i])
      source = this.ups[i]
    }
    this.draw(renderer, this.finish, output)
  }
}
