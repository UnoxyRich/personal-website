import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { MeshoptSimplifier as simplify } from 'meshoptimizer'
import { weave } from './weave.mjs'

await simplify.ready
const temp = process.argv[2]
const destination = new URL('../public/koyo/', import.meta.url)
mkdirSync(destination, { recursive: true })
const read = (chapter, file) => readFileSync(join(temp, chapter, file))
const cuts = new Map()
for (const chapter of ['01', '05', '02', '09']) {
  for (const p of JSON.parse(read(chapter, 'parts.json'))) {
    const bytes = read(chapter, p.file)
    let at = 0
    function array(Type, n) {
      const raw = new Uint8Array(n * Type.BYTES_PER_ELEMENT)
      raw.set(bytes.subarray(at, at + raw.length))
      at += raw.length
      return new Type(raw.buffer)
    }
    const position = array(Float32Array, p.vertices * 3)
    const triangles = array(Uint32Array, p.triangles * 3)
    const slots = array(Uint8Array, p.triangles)
    const uv = p.uv ? array(Float32Array, p.vertices * 2) : null
    if (!cuts.has(p.group)) cuts.set(p.group, [])
    const group = cuts.get(p.group)
    if (p.group === 'leaf' || p.group === 'wagasa') {
      group.push({ position, index: triangles, uv })
      continue
    }
    for (const [id, material] of p.surface.entries()) {
      const selected = []
      for (let j = 0; j < slots.length; j++) {
        if (slots[j] === id) selected.push(triangles[j * 3], triangles[j * 3 + 1], triangles[j * 3 + 2])
      }
      if (!selected.length) continue
      let index = new Uint32Array(selected)
      if (p.limit && index.length > p.limit * 3) {
        const flags = ['canopy', 'acer'].includes(p.group) ? ['Regularize'] : ['Prune', 'Permissive']
        index = simplify.simplify(index, position, 3, p.limit * 3, 0.08, flags)[0]
      }
      // Keep the ordered rings of each bamboo rib for its moving centerline.
      if (p.group === 'ribs') {
        group.push({ position, index, name: p.source, material })
        continue
      }
      // Separate sprays of moss can have more independent vertices than
      // fit in one 16-bit draw. Split only at complete triangle boundaries.
      const chunk =
        position.length > 65535 * 3 && index.length > 65535 && new Set(index).size > 65535
          ? 65535
          : index.length
      for (let start = 0; start < index.length; start += chunk) {
        const slice = index.subarray(start, start + chunk)
        const [remap, count] = simplify.compactMesh(slice)
        const vertices = new Float32Array(count * 3)
        for (let i = 0; i < remap.length; i++) {
          if (remap[i] !== 0xffffffff) {
            for (let k = 0; k < 3; k++) vertices[remap[i] * 3 + k] = position[i * 3 + k]
          }
        }
        group.push({ position: vertices, index: slice, name: p.source, material })
      }
    }
  }
}
const { veins, ...blade } = weave(cuts.get('leaf')[0], cuts.get('wagasa')[0])
cuts.set('blade', [{ ...blade, name: 'Copper / Washi', material: 'leaf' }])
// A lighter cut of the same leaf for individual leaves caught in the breeze.
const small = simplify.simplify(blade.index, blade.position, 3, 3 * 1150, 0.012, ['RegularizeLight'])[0]
const [lookup, vertices] = simplify.compactMesh(small)
const sample = new Float32Array(3 * vertices)
const detail = new Float32Array(4 * vertices)
for (let i = 0; i < lookup.length; ++i) {
  const j = lookup[i]
  if (j === 0xffffffff) continue
  sample.set(blade.position.subarray(i * 3, i * 3 + 3), 3 * j)
  detail.set(blade.parameters.subarray(i * 4, i * 4 + 4), 4 * j)
}
cuts.set('specimen', [
  { name: 'Copper / Airborne', position: sample, parameters: detail, index: small, material: 'scarlet' },
])
const maples = new Float32Array(new Uint8Array(read('05', 'maples.raw')).buffer)
const groves = Object.fromEntries(
  ['09', '10'].map((id) => [
    'trees' + id,
    [new Float32Array(new Uint8Array(read('05', 'trees' + id + '.raw')).buffer), 13],
  ]),
)

const layers = ['filigree', 'highFork', 'overhang', 'midCrown']
const floats = (id, filename) => new Float32Array(new Uint8Array(read(id, filename + '.raw')).buffer)
const plantings = Object.fromEntries(layers.map((key) => [key, [floats('02', key), 13]]))

function pack(name, groups, extras = {}, channels = {}) {
  let size = 0,
    totalFaces = 0
  const chunks = []
  function put(array) {
    const offset = size
    const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
    const pad = (4 - (buf.length % 4)) % 4
    size += buf.length + pad
    chunks.push(buf, Buffer.alloc(pad))
    return offset
  }
  function vector(array, stride) {
    const low = Array(stride).fill(Infinity)
    const high = Array(stride).fill(-Infinity)
    for (let i = 0; i < array.length; i++) {
      const k = i % stride
      low[k] = Math.min(low[k], array[i])
      high[k] = Math.max(high[k], array[i])
    }
    const step = high.map((x, k) => (x - low[k]) / 65535)
    const q = Uint16Array.from(array, (x, i) => Math.round((x - low[i % stride]) / (step[i % stride] || 1)))
    if (!low.every(Number.isFinite)) throw Error(name + ' has invalid coordinates')
    return { offset: put(q), length: q.length, low, step }
  }
  const parts = []
  for (const group of groups) {
    let faces = 0
    if (!cuts.get(group)?.length) throw Error('No mesh for ' + group)
    for (const part of cuts.get(group)) {
      if (part.position.length > 65535 * 3) throw Error(group + ' is too large for 16 bit indices')
      if (!part.index.length) throw Error(group + ' has no triangles')
      parts.push({
        group,
        name: part.name,
        material: part.material,
        position: vector(part.position, 3),
        offset: put(Uint16Array.from(part.index)),
        count: part.index.length,
        target: part.target ? vector(part.target, 3) : undefined,
        parameters: part.parameters ? vector(part.parameters, 4) : undefined,
      })
      faces += part.index.length / 3
    }
    totalFaces += faces
    console.log('  ' + group, cuts.get(group).length + ' parts', faces + ' triangles')
  }
  const tables = {}
  for (const [id, [a, stride]] of Object.entries(extras)) tables[id] = vector(a, stride)
  const maps = {}
  for (const [key, [chapter, width]] of Object.entries(channels)) {
    const data = read(chapter, key + '.raw')
    maps[key] = { offset: put(data), width, height: data.length / (width * 4) }
  }
  const header = Buffer.from(JSON.stringify({ format: 2, parts, tables, maps }))
  const prefix = Buffer.alloc(4)
  prefix.writeUInt32LE(header.length)
  const result = gzipSync(
    Buffer.concat([prefix, header, Buffer.alloc((4 - (header.length % 4)) % 4), ...chunks]),
    { level: 9 },
  )
  writeFileSync(new URL(name + '.kyo', destination), result)
  console.log(name, totalFaces + ' triangles', (result.length / 1024).toFixed(1) + ' KiB')
}
pack('threshold', ['andon', 'screen', 'runner'], {}, { cortex: ['01', 512] })
pack(
  'moonrise',
  ['temple', 'windows', 'spire', 'bough', 'twigs', 'canopy', 'slope09', 'slope10', 'sapling', 'hall'],
  { ...groves, maples: [maples, 13] },
)
pack(
  'maple',
  ['blade', 'dew', 'ribs', 'shaft', 'specimen', 'cord', 'acer', ...layers],
  { veins: [veins, 3], ...plantings, rest: [floats('09', 'rest'), 16] },
  { veinField: ['02', 1024] },
)
pack(
  'nightfall',
  [
    'stone',
    'cap',
    'flame',
    'oil',
    'path',
    'fence',
    'fern',
    'shrub',
    'enclosure',
    'terrace',
    'trunks',
    'grove',
    'haircap',
    'windfall',
    'details',
    'litter',
    'understory',
  ],
  {},
  { loam: ['09', 512] },
)
