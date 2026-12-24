// Quantized room meshes and the coefficients of the original foliage.
// Typed arrays point straight into the decompressed file whenever possible.
type Positions = {
  offset: number
  count: number
  low: number[]
  step: number[]
}
type Shape = Positions & { name: string; start: number; size: number }
type Fan = Positions & { species: string; weights: number; template: number[][] }

export function unpackSpace(bytes: ArrayBuffer) {
  const length = new DataView(bytes).getUint32(0, true)
  const meta: { version: number; shapes: Shape[]; fans: Fan[] } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(bytes, 4, length)),
  )
  if (meta.version !== 1) throw Error('Unsupported courtyard geometry')
  const start = 4 + Math.ceil(length / 4) * 4
  const positions = ({ offset, count, low, step }: Positions) =>
    Float32Array.from(
      new Uint16Array(bytes, start + offset, count * 3),
      (v, i) => low[i % 3] + step[i % 3] * v,
    )
  const shapes = meta.shapes.map((s) => ({
    name: s.name,
    position: positions(s),
    index: new Uint16Array(bytes, start + s.start, s.size),
  }))
  const fans = (meta.fans ?? []).map((f) => ({
    name: f.species,
    center: positions(f),
    template: Float32Array.from(f.template.flat()),
    weights: new Int8Array(bytes, start + f.weights, 9 * f.count),
  }))
  return { shapes, fans }
}
