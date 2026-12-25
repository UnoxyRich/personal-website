// Positions are 16-bit offsets within each object's bounds. The two local
// axes and the baked light for each leaf stay quantized on the GPU.
type Positions = {
  offset: number
  count: number
  low: number[]
  step: number[]
}
type Shape = Positions & { name: string; start: number; size: number; layer?: string; input?: number }
export type Subject = {
  contour: Float32Array
  name: string
  center: [number, number, number]
  span: number
  axes: number[][][]
}
type Leaf = Positions & { kind: string; axes: number; rgb: number; scale: number; original: number }
export type Grove = Pick<Leaf, 'kind' | 'scale' | 'count' | 'original'> & {
  center: Float32Array
  axes: Int8Array
  rgb: Uint8Array
}
export function unpackSpace(bytes: ArrayBuffer) {
  const length = new DataView(bytes).getUint32(0, true)
  const meta: {
    version: number
    shapes: Shape[]
    plants?: Leaf[]
    subject?: Omit<Subject, 'contour'> & { contour: Positions }
    frame: number[]
    room: number[]
    sky: number[]
  } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)))
  if (meta.version !== 1) throw Error('Unsupported Kōyō geometry')
  const start = 4 + Math.ceil(length / 4) * 4
  const positions = ({ offset, count, low, step }: Positions) => {
    const xyz = new Uint16Array(bytes, start + offset, count * 3)
    const result = new Float32Array(count * 3)
    for (let i = 0; i < xyz.length; i += 3) {
      result[i] = low[0] + step[0] * xyz[i]
      result[i + 1] = low[1] + step[1] * xyz[i + 1]
      result[i + 2] = low[2] + step[2] * xyz[i + 2]
    }
    return result
  }
  const shapes = meta.shapes.map((s) => ({
    name: s.name,
    layer: s.layer,
    input: s.input,
    position: positions(s),
    index: new Uint16Array(bytes, start + s.start, s.size),
  }))
  const plants: Grove[] = (meta.plants ?? []).map((f) => ({
    kind: f.kind,
    scale: f.scale,
    original: f.original,
    count: f.count,
    center: positions(f),
    axes: new Int8Array(bytes, start + f.axes, 6 * f.count),
    rgb: new Uint8Array(bytes, start + f.rgb, 3 * f.count),
  }))
  const subject = meta.subject && { ...meta.subject, contour: positions(meta.subject.contour) }
  return { shapes, plants, subject, frame: meta.frame, room: meta.room, sky: meta.sky }
}
