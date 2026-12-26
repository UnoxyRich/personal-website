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
export function layerShader({ from, to, weight, bias }: Network['layers'][number], last: boolean, buffers = Math.ceil(to / 4)) {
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
    ${each(buffers, (i) => `layout(location = ${i}) out highp vec4 o${i};`)}
    void main() {
      ivec2 p = ivec2(gl_FragCoord.xy), edge = textureSize(uIn0, 0) - 1, q;
      vec4 s;
      ${each(buffers - outputs, (i) => `o${outputs + i} = vec4(0.);`)}
      ${each(outputs, (o) => `o${o} = vec4(${[0, 1, 2, 3].map((r) => f(bias[o * 4 + r] ?? 0)).join(',')});`)}
      ${lines.join('\n')}
      ${last ? '' : each(outputs, (o) => `o${o} = max(o${o}, 0.);`)}
    }`
}
