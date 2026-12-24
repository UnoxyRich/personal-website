import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'
import { unpack } from '../src/scene/geometry.ts'
import { MeshoptSimplifier as simplify } from 'meshoptimizer'
import { measure } from '../src/measure.ts'
await simplify.ready
const temp = process.argv[2]
const destination = process.argv[3] || new URL('../public/koyo/', import.meta.url).pathname
mkdirSync(destination, { recursive: true })
const read = (name) => readFileSync(join(temp, name))
const { parts, view } = JSON.parse(read('data.json'))
const source = parts.map(({ name, kind, file, count, faces }) => {
  const raw = new Uint8Array(read(file)).buffer
  return {
    name,
    kind,
    position: new Float32Array(raw, 0, 3 * count),
    index: new Uint32Array(raw, count * 12, faces * 3),
  }
})

// Preserve all six panel boundaries. Sample the original corrugation at
// regular intervals and move the subpixel fibre detail into the shader.
function paper(part) {
  if (part.position.length !== 6 * 37 * 33 * 3) throw Error('Washi grid changed')
  const idx = []
  for (let face = 0; face < 6; face++)
    for (let y = 0; y < 32; y += 4)
      for (let x = 0; x < 36; x += 4) {
        const a = face * 37 * 33 + y * 37 + x,
          b = a + 4,
          d = a + 4 * 37,
          c = d + 4
        idx.push(a, b, c, a, c, d)
      }
  return { ...part, index: Uint32Array.from(idx) }
}

// Cubic interpolation around the two periodic axes keeps the cross section
// round even when the sample count no longer divides the original ring.
function link(part) {
  const around = 16,
    sides = 6
  const idx = [],
    vertices = []
  if (part.position.length !== 44 * 10 * 3) throw Error('Link profile changed')
  function cubic(x, n, get) {
    const i = Math.floor(x),
      t = x - i
    const a = get((i - 1 + n) % n),
      b = get(i),
      c = get((i + 1) % n),
      d = get((i + 2) % n)
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  }
  for (let j = 0; j < around; j++)
    for (let i = 0; i < sides; i++) {
      // Replacing a decagonal wire with a hexagon narrows its mean profile.
      // A 4% radius adjustment gave better worst-case overlap in the sweep.
      for (let k = 0; k < 3; k++) {
        const center = cubic(
          (44 * j) / around,
          44,
          (y) => (part.position[3 * (y * 10) + k] + part.position[3 * (y * 10 + 5) + k]) * 0.5,
        )
        const point = cubic((44 * j) / around, 44, (y) =>
          cubic((10 * i) / sides, 10, (x) => part.position[3 * (y * 10 + x) + k]),
        )
        vertices.push(center + (point - center) * 1.04)
      }
      const a = j * sides + i,
        b = ((j + 1) % around) * sides + i,
        d = j * sides + ((i + sides - 1) % sides),
        c = ((j + 1) % around) * sides + ((i + sides - 1) % sides)
      idx.push(a, b, c, a, c, d)
    }
  return { ...part, index: Uint32Array.from(idx), position: Float32Array.from(vertices) }
}
function optimize(part) {
  const key = part.name.split('.')[0]
  if (key === 'Pleated washi') return paper(part)
  if (key === 'Forged chain') return link(part)
  const limit = {
    'Lower pan': 332,
    'Lotus drop': 230,
    'Lotus finial': 230,
    'Lotus edge': 82,
    'Hook collar': 88,
    Bracket: 124,
    Bell: 78,
    Rim: 126,
    Trim: 144,
    'Lip of eaves': 160,
    'Weather cap': 430,
    'Upturned horn': 102,
  }[key]
  if (!limit) return { ...part, index: part.index.slice() }
  const [index] = simplify.simplify(part.index, part.position, 3, limit * 3, 0.017, ['RegularizeLight'])
  return { ...part, index }
}
function compact(part) {
  const [remap, count] = simplify.compactMesh(part.index)
  const position = new Float32Array(count * 3)
  for (let i = 0; i < remap.length; i++)
    if (remap[i] !== 0xffffffff) {
      for (let k = 0; k < 3; k++) position[3 * remap[i] + k] = part.position[3 * i + k]
    }
  return { ...part, position }
}
const result = source.map(optimize).map(compact)

function pack(filename, items) {
  const chunks = [],
    header = []
  let bytes = 0,
    triangleCount = 0
  function put(array) {
    const offset = bytes
    const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
    const pad = -buf.length & 3
    bytes += buf.length + pad
    chunks.push(buf, Buffer.alloc(pad))
    return offset
  }
  for (const { name, kind, position, index } of items) {
    if (!index.length || position.length / 3 > 65535) throw Error('Invalid part ' + name)
    const low = [Infinity, Infinity, Infinity],
      high = low.map((x) => -x)
    position.forEach((v, i) => {
      low[i % 3] = Math.min(v, low[i % 3])
      high[i % 3] = Math.max(v, high[i % 3])
    })
    const step = high.map((v, i) => (v - low[i]) / 65535)
    const xyz = Uint16Array.from(position, (v, i) => Math.round((v - low[i % 3]) / (step[i % 3] || 1)))
    header.push({
      name,
      kind,
      low,
      step,
      vertices: position.length / 3,
      offset: put(xyz),
      length: index.length,
      start: put(Uint16Array.from(index)),
    })
    triangleCount += index.length / 3
  }
  const info = Buffer.from(JSON.stringify({ version: 3, view, parts: header }))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(info.length)
  const bin = gzipSync(Buffer.concat([prefix, info, Buffer.alloc(-info.length & 3), ...chunks]), { level: 9 })
  writeFileSync(join(destination, filename), bin)
  return { triangles: triangleCount, bytes: bin.length }
}
const baseline = pack('source.kyo', source)
const optimized = pack('lantern.kyo', result)
const decode = (file) =>
  unpack(new Uint8Array(gunzipSync(readFileSync(join(destination, file)))).buffer).parts
writeFileSync(join(destination, 'courtyard.kyo'), gzipSync(read('depth.raw'), { level: 9 }))
const stats = {
  baseline,
  optimized,
  parts: source.map((part, i) => ({
    name: part.name,
    before: part.index.length / 3,
    after: result[i].index.length / 3,
  })),
  silhouette: measure(decode('source.kyo'), decode('lantern.kyo')),
}
writeFileSync(join(destination, 'measurements.json'), JSON.stringify(stats, null, 2) + '\n')
console.log(baseline, optimized, 'IoU min/mean', stats.silhouette.minimum, stats.silhouette.average)
