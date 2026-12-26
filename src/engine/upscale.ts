import { GLSL3, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three'
import screenVertex from './glsl/screen.vert?raw'
import { layerShader, type Network } from './network.ts'

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

export class Upscaler {
  private passes: { material: ShaderMaterial; inputs: number }[]
  // Layers take turns in two sets of buffers, which keeps the memory small.
  private buffers: WebGLRenderTarget[]
  private join: ShaderMaterial
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private scene = new Scene()

  constructor(network: Network) {
    const buffers = Math.ceil(Math.max(...network.layers.map((l) => l.to)) / 4)
    this.passes = network.layers.map((layer, i) => {
      const inputs = Math.ceil(layer.from / 4)
      const uniforms = Object.fromEntries(Array.from({ length: inputs }, (_, k) => ['uIn' + k, { value: null }]))
      return {
        inputs,
        material: new ShaderMaterial({
          glslVersion: GLSL3,
          vertexShader: screenVertex,
          fragmentShader: layerShader(layer, i === network.layers.length - 1, buffers),
          uniforms,
          depthTest: false,
          depthWrite: false,
        }),
      }
    })
    this.buffers = [0, 1].map(
      () =>
        new WebGLRenderTarget(4, 4, {
          count: buffers,
          type: HalfFloatType,
          minFilter: NearestFilter,
          magFilter: NearestFilter,
          depthBuffer: false,
        }),
    )
    // Every drawn pixel becomes four. The network adds what plain stretching misses.
    this.join = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: screenVertex,
      fragmentShader: `
        uniform highp sampler2D uSmall;
        uniform highp sampler2D uRed;
        uniform highp sampler2D uGreen;
        uniform highp sampler2D uBlue;
        uniform float uShare;
        out vec4 color;
        void main() {
          ivec2 full = ivec2(gl_FragCoord.xy), p = full >> 1, s = full & 1, edge = textureSize(uSmall, 0) - 1;
          vec3 base = texelFetch(uSmall, p, 0).rgb + texelFetch(uSmall, min(p + ivec2(s.x, 0), edge), 0).rgb
                    + texelFetch(uSmall, min(p + ivec2(0, s.y), edge), 0).rgb + texelFetch(uSmall, min(p + s, edge), 0).rgb;
          int k = s.x + 2 * s.y;
          vec3 extra = vec3(texelFetch(uRed, p, 0)[k], texelFetch(uGreen, p, 0)[k], texelFetch(uBlue, p, 0)[k]);
          color = vec4(max(base * .25 + extra * uShare, 0.), 1.);
        }`,
      uniforms: { uSmall: { value: null }, uRed: { value: null }, uGreen: { value: null }, uBlue: { value: null }, uShare: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    })
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  // Compile and run every layer once at a tiny size, one at a time while nothing moves, so
  // the first real use does not stall.
  async warm(renderer: WebGLRenderer, calm: () => Promise<void>) {
    const tiny = new WebGLRenderTarget(4, 4, { count: this.buffers[0].textures.length, type: HalfFloatType, depthBuffer: false })
    const one = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false })
    for (const material of [...this.passes.map((p) => p.material), this.join]) {
      this.quad.material = material
      renderer.setRenderTarget(material === this.join ? one : tiny)
      await renderer.compileAsync(this.scene, camera)
      await calm()
      this.quad.material = material
      renderer.setRenderTarget(material === this.join ? one : tiny)
      renderer.render(this.scene, camera)
    }
    tiny.dispose()
    one.dispose()
  }

  // Only the part inside `window` is worked out: left, bottom, width, height in small pixels.
  run(renderer: WebGLRenderer, small: Texture, width: number, height: number, output: WebGLRenderTarget, share = 1, window = [0, 0, width, height]) {
    const [x, y, w, h] = window
    const limit = (target: WebGLRenderTarget, by: number) => {
      target.scissorTest = true
      target.scissor.set(x * by, y * by, w * by, h * by)
    }
    let inputs: Texture[] = [small]
    this.passes.forEach(({ material, inputs: n }, turn) => {
      const target = this.buffers[turn % 2]
      target.setSize(width, height)
      limit(target, 1)
      for (let i = 0; i < n; i++) material.uniforms['uIn' + i].value = inputs[i]
      this.quad.material = material
      renderer.setRenderTarget(target)
      renderer.render(this.scene, camera)
      inputs = target.textures
    })
    const u = this.join.uniforms
    u.uSmall.value = small
    ;[u.uRed.value, u.uGreen.value, u.uBlue.value] = inputs
    u.uShare.value = share
    this.quad.material = this.join
    limit(output, 2)
    renderer.setRenderTarget(output)
    renderer.render(this.scene, camera)
  }
}
