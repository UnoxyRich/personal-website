import { GLSL3, HalfFloatType, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three'
import screenVertex from './glsl/screen.vert?raw'

// A small convolutional network that rebuilds a frame from a quarter of its pixels.
// tools/pixels/train.py writes the weights. Each layer is one fragment shader with
// the weights compiled in, so the graphics card runs it like any other effect.
export type Network = {
  layers: { from: number; to: number; weight: number[]; bias: number[] }[]
}

// Weights arrive as half floats in base64: every layer in order, weights then biases.
export function readNetwork(sizes: [from: number, to: number][], data: string): Network {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const half = new Uint16Array(bytes.buffer)
  let at = 0
  const take = (n: number) => Array.from(half.subarray(at, (at += n)), fromHalf)
  return { layers: sizes.map(([from, to]) => ({ from, to, weight: take(to * from * 9), bias: take(to) })) }
}
export function fromHalf(h: number) {
  const sign = h & 0x8000 ? -1 : 1,
    exponent = (h >> 10) & 31,
    fraction = h & 1023
  return exponent ? sign * 2 ** (exponent - 15) * (1 + fraction / 1024) : sign * 2 ** -14 * (fraction / 1024)
}

const f = (v: number) => {
  const s = v.toPrecision(5)
  return /[.e]/.test(s) ? s : s + '.'
}

// One layer: nine neighbours, each a few textures, each multiplied by a 4x4 block.
export function layerShader({ from, to, weight, bias }: Network['layers'][number], last: boolean) {
  const inputs = Math.ceil(from / 4),
    outputs = Math.ceil(to / 4)
  const at = (o: number, i: number, k: number) => (o < to && i < from ? weight[(o * from + i) * 9 + k] : 0)
  const lines: string[] = []
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) {
      const k = y * 3 + x
      lines.push(`q = clamp(p + ivec2(${x - 1}, ${y - 1}), ivec2(0), edge);`)
      for (let t = 0; t < inputs; t++) {
        lines.push(`s = texelFetch(uIn${t}, q, 0);`)
        for (let o = 0; o < outputs; o++) {
          const m: string[] = []
          for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m.push(f(at(o * 4 + r, t * 4 + c, k)))
          lines.push(`o${o} += mat4(${m.join(',')}) * s;`)
        }
      }
    }
  const each = (n: number, make: (i: number) => string) => Array.from({ length: n }, (_, i) => make(i)).join('\n')
  return `
    ${each(inputs, (i) => `uniform highp sampler2D uIn${i};`)}
    ${each(outputs, (i) => `layout(location = ${i}) out highp vec4 o${i};`)}
    void main() {
      ivec2 p = ivec2(gl_FragCoord.xy), edge = textureSize(uIn0, 0) - 1, q;
      vec4 s;
      ${each(outputs, (o) => `o${o} = vec4(${[0, 1, 2, 3].map((r) => f(bias[o * 4 + r] ?? 0)).join(',')});`)}
      ${lines.join('\n')}
      ${last ? '' : each(outputs, (o) => `o${o} = max(o${o}, 0.);`)}
    }`
}

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

export class Upscaler {
  private passes: { material: ShaderMaterial; target: WebGLRenderTarget; inputs: number }[]
  private join: ShaderMaterial
  private quad = new Mesh(new PlaneGeometry(2, 2))
  private scene = new Scene()

  constructor(network: Network) {
    this.passes = network.layers.map((layer, i) => {
      const inputs = Math.ceil(layer.from / 4)
      const uniforms = Object.fromEntries(Array.from({ length: inputs }, (_, k) => ['uIn' + k, { value: null }]))
      return {
        inputs,
        material: new ShaderMaterial({
          glslVersion: GLSL3,
          vertexShader: screenVertex,
          fragmentShader: layerShader(layer, i === network.layers.length - 1),
          uniforms,
          depthTest: false,
          depthWrite: false,
        }),
        target: new WebGLRenderTarget(4, 4, {
          count: Math.ceil(layer.to / 4),
          type: HalfFloatType,
          minFilter: NearestFilter,
          magFilter: NearestFilter,
          depthBuffer: false,
        }),
      }
    })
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

  // Compile ahead of time, so the first use does not stall a frame.
  async warm(renderer: WebGLRenderer) {
    for (const material of [...this.passes.map((p) => p.material), this.join]) {
      this.quad.material = material
      await renderer.compileAsync(this.scene, camera)
    }
  }

  run(renderer: WebGLRenderer, small: Texture, width: number, height: number, output: WebGLRenderTarget, share = 1) {
    let inputs: Texture[] = [small]
    for (const { material, target, inputs: n } of this.passes) {
      target.setSize(width, height)
      for (let i = 0; i < n; i++) material.uniforms['uIn' + i].value = inputs[i]
      this.quad.material = material
      renderer.setRenderTarget(target)
      renderer.render(this.scene, camera)
      inputs = target.textures
    }
    const u = this.join.uniforms
    u.uSmall.value = small
    ;[u.uRed.value, u.uGreen.value, u.uBlue.value] = inputs
    u.uShare.value = share
    this.quad.material = this.join
    renderer.setRenderTarget(output)
    renderer.render(this.scene, camera)
  }
}
