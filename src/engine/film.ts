import { GLSL3, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three'
import screenVertex from './glsl/screen.vert?raw'
import finalFragment from './glsl/final.frag?raw'

const LEVELS = 4
const target = (samples = 0, depth = false) =>
  new WebGLRenderTarget(8, 8, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth, samples })

// The picture is drawn into a high range buffer first. Bright paper and flames
// spill a little light, then the frame is graded and written to the page.
export class Film {
  readonly frame = target(4, true)
  // A quarter of the pixels, and the full frame a network rebuilds from them.
  readonly small = target(4, true)
  readonly rebuilt = target()
  readonly mirror = target(0, true)
  // The reflection after the lacquer has softened it, and the name on its own.
  readonly glaze = target()
  readonly echo = new WebGLRenderTarget(8, 8, { minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 })
  readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  readonly finish: ShaderMaterial
  // Size of the reflection, as a share of the picture.
  share = 0.4
  private levels = Array.from({ length: LEVELS }, () => target())
  private ups = Array.from({ length: LEVELS - 1 }, () => target())
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private scene = new Scene()
  private down: ShaderMaterial
  private up: ShaderMaterial
  private smear: ShaderMaterial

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
    // Polished lacquer spreads light along the line of sight, so only up and down.
    this.smear = pass(
      `uniform sampler2D uSource; uniform float uSpread;
       in vec2 vScreen; out vec4 color;
       void main() {
         vec2 uv = vScreen * .5 + .5;
         vec3 c = vec3(0.); float w = 0.;
         for (int i = -7; i <= 7; i++) {
           float x = float(i) * .4, k = exp(-.5 * x * x);
           c += texture(uSource, uv + vec2(0., x * uSpread)).rgb * k; w += k;
         }
         color = vec4(c / w, 1.);
       }`,
      { uSource: { value: this.mirror.texture }, uSpread: { value: 0.002 } },
    )
    this.finish = pass(finalFragment, {
      uFilm: { value: this.frame.texture },
      uFull: { value: this.frame.texture },
      uFullShare: { value: 0 },
      uSmall: { value: this.small.texture },
      uRoom: { value: null },
      uLoupe: { value: new Vector4(0, 0, 1, 0) },
      uPlate: { value: new Vector4(1, 1, 0, 0) },
      uSparse: { value: 0 },
      uFill: { value: 0 },
      uSplit: { value: -1 },
      uBloom: { value: this.ups[0].texture },
      uSize: { value: new Vector2() },
      uScrim: { value: new Vector4() },
      uHush: { value: 0.56 },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uVignette: { value: 0.3 },
      uSpill: { value: 0.33 },
    })
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  resize(width: number, height: number, samples: number) {
    for (const film of [this.frame, this.small]) {
      if (film.samples === samples) continue
      film.dispose()
      film.samples = samples
    }
    this.frame.setSize(width, height)
    // The lacquer blurs its reflection, so a smaller picture is enough. The name is not
    // blurred and gets a sharper one of its own.
    this.mirror.setSize(Math.ceil(width * this.share), Math.ceil(height * this.share))
    this.glaze.setSize(Math.ceil(width * this.share), Math.ceil(height * this.share))
    this.echo.setSize(Math.ceil(width * 0.6), Math.ceil(height * 0.6))
    // Glow starts at a quarter of the size.
    let [w, h] = [width / 2, height / 2]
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

  // Spread is the blur in half screen heights, measured from the original render.
  polish(renderer: WebGLRenderer, spread: number) {
    this.smear.uniforms.uSpread.value = spread
    this.draw(renderer, this.smear, this.glaze)
  }

  // The half resolution buffers only take up memory once they are used.
  halve() {
    const { width, height } = this.frame
    this.small.setSize(width / 2, height / 2)
    this.rebuilt.setSize(width, height)
  }

  develop(renderer: WebGLRenderer, film: WebGLRenderTarget = this.frame, output: WebGLRenderTarget | null = null) {
    let source = film
    this.finish.uniforms.uFilm.value = film.texture
    if (this.finish.uniforms.uSpill.value === 0) {
      this.draw(renderer, this.finish, output)
      return
    }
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
