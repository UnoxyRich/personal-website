// Pack the assembled layers for the browser.
//
//   node tools/scene/compress.mjs <raw dir> <assembled dir> <output dir>
//
// Every file is one gzip stream: a length-prefixed JSON header, then blocks
// encoded with meshoptimizer. src/engine/load.ts reads the same layout.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { chainSettings, link } from './link.mjs'

const [raw, set, out] = process.argv.slice(2)
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
mkdirSync(out, { recursive: true })

const slice = (path) => {
  const b = readFileSync(path)
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const f32 = (name) => new Float32Array(slice(join(set, name)))
const u32 = (name) => new Uint32Array(slice(join(set, name)))
const u8 = (name) => new Uint8Array(slice(join(set, name)))
const manifest = JSON.parse(readFileSync(join(set, 'set.json')))

class Pack {
  blocks = []
  bytes = 0
  put(data, info) {
    const pad = -data.byteLength & 3
    const entry = { at: this.bytes, bytes: data.byteLength, ...info }
    this.blocks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength), Buffer.alloc(pad))
    this.bytes += data.byteLength + pad
    return entry
  }
  // stride is in bytes and must be a multiple of four.
  vertices(array, stride) {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
    const count = bytes.byteLength / stride
    return this.put(MeshoptEncoder.encodeVertexBuffer(bytes, count, stride), { count, stride })
  }
  triangles(index) {
    if (!index.length) return { at: 0, bytes: 0, count: 0, size: 4 }
    const bytes = new Uint8Array(index.buffer, index.byteOffset, index.byteLength)
    return this.put(MeshoptEncoder.encodeIndexBuffer(bytes, index.length, 4), { count: index.length, size: 4 })
  }
  write(name, header) {
    const text = Buffer.from(JSON.stringify(header))
    const size = Buffer.alloc(4)
    size.writeUInt32LE(text.length)
    const file = Buffer.concat([size, text, Buffer.alloc(-(text.length + 4) & 7), ...this.blocks])
    const zipped = gzipSync(file, { level: 9 })
    writeFileSync(join(out, name), zipped)
    console.log(name, (zipped.length / 1024).toFixed(0) + ' KB')
  }
}

const bounds = (xyz, stride = 3) => {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < xyz.length; i += stride)
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], xyz[i + k])
      high[k] = Math.max(high[k], xyz[i + k])
    }
  const step = high.map((v, k) => Math.max(1e-9, (v - low[k]) / 65535))
  return { low, step }
}
const quant = (v, k, { low, step }) => Math.max(0, Math.min(65535, Math.round((v - low[k]) / step[k])))

// Reorder triangles for the vertex cache without mixing seen and unseen ones.
function group(index, seen, vertices) {
  const parts = [index.slice(0, seen * 3), index.slice(seen * 3)]
  const remap = new Uint32Array(vertices).fill(0xffffffff)
  let next = 0
  const ordered = parts.map((part) => {
    if (!part.length) return part
    const copy = part.slice()
    const [order] = MeshoptEncoder.reorderMesh(copy, true, true)
    const back = new Uint32Array(vertices)
    for (let v = 0; v < order.length; v++) if (order[v] !== 0xffffffff) back[order[v]] = v
    const result = copy.map((v) => back[v])
    return result.map((v) => (remap[v] === 0xffffffff ? (remap[v] = next++) : remap[v]))
  })
  return { ordered, remap, used: next }
}

const pack = new Pack()
const header = { version: 1, solids: [], leaves: [], ridge: { species: [] } }

for (const layer of manifest.solids) {
  const xyz = f32(layer.name + '.position.f32'),
    normal = f32(layer.name + '.normal.f32'),
    light = u8(layer.name + '.light.u8'),
    index = u32(layer.name + '.index.u32')
  const box = bounds(xyz)
  const { ordered, remap, used } = group(index, layer.seen, layer.vertices)
  const packed = new Uint16Array(used * 4),
    normals = new Int8Array(used * 4)
  for (let v = 0; v < layer.vertices; v++) {
    const t = remap[v]
    if (t === 0xffffffff) continue
    for (let k = 0; k < 3; k++) {
      packed[4 * t + k] = quant(xyz[3 * v + k], k, box)
      normals[4 * t + k] = Math.round(127 * normal[3 * v + k])
    }
    packed[4 * t + 3] = light[2 * v] | (light[2 * v + 1] << 8)
  }
  header.solids.push({
    name: layer.name,
    ...box,
    vertices: pack.vertices(packed, 8),
    normals: layer.smooth ? pack.vertices(normals, 4) : null,
    seen: pack.triangles(ordered[0]),
    rest: pack.triangles(ordered[1]),
  })
}

// Sort instances along a Morton curve inside each group. Neighbours compress well.
function morton(root, from, to) {
  const box = bounds(root)
  const key = (i) => {
    let m = 0n
    for (let k = 0; k < 3; k++) {
      const v = quant(root[3 * i + k], k, box) >> 6
      for (let b = 0; b < 10; b++) if (v & (1 << b)) m |= 1n << BigInt(3 * b + k)
    }
    return m
  }
  return Array.from({ length: to - from }, (_, i) => from + i)
    .map((i) => [key(i), i])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map((e) => e[1])
}

for (const leaf of manifest.leaves) {
  const root = f32(leaf.name + '.root.f32'),
    axes = f32(leaf.name + '.axes.f32'),
    light = u8(leaf.name + '.light.u8')
  const box = bounds(root)
  let reach = 0
  for (const v of axes) reach = Math.max(reach, Math.abs(v))
  const order = [...morton(root, 0, leaf.seen), ...morton(root, leaf.seen, leaf.count)]
  const place = new Uint16Array(leaf.count * 4),
    frame = new Int8Array(leaf.count * 8)
  order.forEach((s, t) => {
    for (let k = 0; k < 3; k++) {
      place[4 * t + k] = quant(root[3 * s + k], k, box)
      frame[8 * t + k] = Math.round((127 * axes[6 * s + k]) / reach)
      frame[8 * t + 4 + k] = Math.round((127 * axes[6 * s + 3 + k]) / reach)
    }
    place[4 * t + 3] = light[2 * s] | (light[2 * s + 1] << 8)
  })
  header.leaves.push({
    name: leaf.name,
    ...box,
    reach,
    count: leaf.count,
    seen: leaf.seen,
    proto: leaf.proto,
    levels: leaf.levels,
    place: pack.vertices(place, 8),
    frame: pack.vertices(frame, 8),
  })
}

{
  const twig = f32('twig.f32'),
    light = u8('twig.light.u8'),
    { count, seen } = manifest.twigs
  const ends = new Float32Array(count * 3 * 2)
  for (let i = 0; i < count; i++) ends.set(twig.subarray(8 * i, 8 * i + 6), 6 * i)
  const box = bounds(ends)
  let thick = 0
  for (let i = 0; i < count; i++) thick = Math.max(thick, twig[8 * i + 6], twig[8 * i + 7])
  const starts = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) starts.set(twig.subarray(8 * i, 8 * i + 3), 3 * i)
  const order = [...morton(starts, 0, seen), ...morton(starts, seen, count)]
  const data = new Uint16Array(count * 8)
  order.forEach((s, t) => {
    for (let e = 0; e < 2; e++)
      for (let k = 0; k < 3; k++) data[8 * t + 4 * e + k] = quant(twig[8 * s + 3 * e + k], k, box)
    data[8 * t + 3] = Math.round((255 * twig[8 * s + 6]) / thick) | (Math.round((255 * twig[8 * s + 7]) / thick) << 8)
    data[8 * t + 7] = light[2 * s] | (light[2 * s + 1] << 8)
  })
  header.twigs = { ...box, thick, count, seen, data: pack.vertices(data, 16) }
}

// The ridge. Each tree keeps its trunk and a few of its leaf cards, enlarged so
// the crown covers the same area.
{
  const cards = 76
  const wanted = { oak: 3, cedar: 2 }
  const chosen = []
  const placements = []
  for (const tree of manifest.ridge) {
    const kind = tree.key.includes('cedar') ? 'cedar' : tree.key.includes('oak') ? 'oak' : null
    const matrix = f32(`ridge.${tree.key}.matrix.f32`)
    const xyz = f32(`ridge.${tree.key}.position.f32`),
      index = u32(`ridge.${tree.key}.index.u32`)
    if (!kind) {
      const [light] = MeshoptSimplifier.simplify(index, xyz, 3, 2400, 0.02, ['LockBorder'])
      const world = new Float32Array(xyz.length)
      for (let v = 0; v < xyz.length; v += 3)
        for (let k = 0; k < 3; k++)
          world[v + k] = matrix[4 * k] * xyz[v] + matrix[4 * k + 1] * xyz[v + 1] + matrix[4 * k + 2] * xyz[v + 2] + matrix[4 * k + 3]
      const [remap, unique] = MeshoptSimplifier.compactMesh(light)
      const p = new Float32Array(unique * 3)
      for (let v = 0; v < remap.length; v++)
        if (remap[v] !== 0xffffffff) for (let k = 0; k < 3; k++) p[3 * remap[v] + k] = world[3 * v + k]
      const box = bounds(p),
        q = new Uint16Array(unique * 4)
      for (let v = 0; v < unique; v++) for (let k = 0; k < 3; k++) q[4 * v + k] = quant(p[3 * v + k], k, box)
      header.ridge.slope = { ...box, vertices: pack.vertices(q, 8), index: pack.triangles(light) }
      continue
    }
    let slot = chosen.findIndex((c) => c.key === tree.key)
    if (slot < 0 && chosen.filter((c) => c.kind === kind).length < wanted[kind]) {
      slot = chosen.length
      // Quads are four consecutive vertices. The trunk is the last component.
      const quads = []
      for (let t = 0; t < index.length; t += 6) {
        const low = Math.min(...index.subarray(t, t + 6)),
          high = Math.max(...index.subarray(t, t + 6))
        if (high - low === 3) quads.push(low)
      }
      const random = (i) => {
        const x = Math.sin(i * 91.7 + slot * 17.3) * 43758.5453
        return x - Math.floor(x)
      }
      const picked = quads
        .map((q, i) => [random(i), q])
        .sort((a, b) => a[0] - b[0])
        .slice(0, cards)
        .map((e) => e[1])
      const grow = Math.sqrt(quads.length / cards) * 0.78
      const p = []
      const idx = []
      let height = 0
      for (let i = 2; i < xyz.length; i += 3) height = Math.max(height, xyz[i])
      for (const q of picked) {
        const c = [0, 1, 2].map((k) => (xyz[3 * q + k] + xyz[3 * q + 3 + k] + xyz[3 * q + 6 + k] + xyz[3 * q + 9 + k]) / 4)
        const base = p.length / 3
        for (let v = 0; v < 4; v++) for (let k = 0; k < 3; k++) p.push(c[k] + (xyz[3 * (q + v) + k] - c[k]) * grow)
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
      const foot = p.length / 3
      for (const [x, y, z] of [[-0.05, -0.03, 0], [0.05, -0.03, 0], [0, 0.06, 0], [0, 0, height * 0.86]]) p.push(x, y, z)
      idx.push(foot, foot + 1, foot + 3, foot + 1, foot + 2, foot + 3, foot + 2, foot, foot + 3)
      const box = bounds(p),
        q16 = new Uint16Array((p.length / 3) * 4)
      for (let v = 0; v < p.length / 3; v++) for (let k = 0; k < 3; k++) q16[4 * v + k] = quant(p[3 * v + k], k, box)
      chosen.push({ key: tree.key, kind, ...box, vertices: pack.vertices(q16, 8), index: pack.triangles(Uint32Array.from(idx)) })
    }
    if (slot < 0) {
      const options = chosen.map((c, i) => [c, i]).filter(([c]) => c.kind === kind)
      slot = options[placements.length % options.length][1]
    }
    for (let i = 0; i < matrix.length; i += 12) placements.push([slot, matrix.subarray(i, i + 12)])
  }
  placements.sort((a, b) => a[0] - b[0] || a[1][11] - b[1][11])
  const where = new Float32Array(placements.length * 3)
  placements.forEach(([, m], i) => where.set([m[3], m[7], m[11]], 3 * i))
  const box = bounds(where)
  let reach = 0
  for (const [, m] of placements) for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) reach = Math.max(reach, Math.abs(m[k]))
  const data = new Int16Array(placements.length * 12)
  const unsigned = new Uint16Array(data.buffer)
  placements.forEach(([, m], i) => {
    ;[3, 7, 11].forEach((k, j) => (unsigned[12 * i + j] = quant(m[k], j, box)))
    ;[0, 1, 2, 4, 5, 6, 8, 9, 10].forEach((k, j) => (data[12 * i + 3 + j] = Math.round((32767 * m[k]) / reach)))
  })
  let from = 0
  header.ridge.species = chosen.map((c, i) => {
    const count = placements.filter((p) => p[0] === i).length
    const entry = { ...c, from, count }
    from += count
    return entry
  })
  Object.assign(header.ridge, { ...box, reach, count: placements.length, place: pack.vertices(data, 24) })
}
pack.write('set.bin', header)

// The lantern: the source mesh, the fitted mesh, and for every source vertex the
// fitted vertex it slides to while the mesh gets lighter.
{
  const scene = JSON.parse(readFileSync(join(raw, 'scene.json')))
  const all = slice(join(raw, 'positions.f32')),
    tri = slice(join(raw, 'triangles.u32'))
  const parts = scene.items
    .filter((i) => i.name.startsWith('Tsuri-dōrō'))
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .map((i) => {
      const position = new Float32Array(all, i.vertexBase * 12, i.vertices * 3)
      const index = new Uint32Array(tri, i.triangleBase * 12, i.triangles * 3).map((v) => v - i.vertexBase)
      const name = i.name.replace(/\s+/g, ' ').split('/ ').pop()
      const kind = i.material.includes('Kozo') ? 'paper' : i.material.includes('Burnished') ? 'gold' : 'bronze'
      return { name, kind, position, index }
    })
  const limit = {
    'Lower pan': 332, 'Lotus drop': 230, 'Lotus finial': 230, 'Lotus edge': 82, 'Hook collar': 88, Bracket: 124,
    Bell: 78, Rim: 126, Trim: 144, 'Lip of eaves': 160, 'Weather cap': 430, 'Upturned horn': 102,
  }
  // The washi is six pleated panels of 37 x 33 points. Keep every fourth one.
  const paper = (part) => {
    const index = []
    for (let face = 0; face < 6; face++)
      for (let y = 0; y < 32; y += 4)
        for (let x = 0; x < 36; x += 4) {
          const a = face * 37 * 33 + y * 37 + x, b = a + 4, d = a + 4 * 37, c = d + 4
          index.push(a, b, c, a, c, d)
        }
    return { position: part.position, index: Uint32Array.from(index) }
  }
  const lighter = (part) => {
    const key = part.name.split('.')[0]
    if (key === 'Pleated washi') return paper(part)
    if (key === 'Forged chain') return link(part, chainSettings)
    if (!limit[key]) return part
    const [index] = MeshoptSimplifier.simplify(part.index, part.position, 3, limit[key] * 3, 0.017, ['RegularizeLight'])
    return { position: part.position, index }
  }
  const compact = ({ position, index }) => {
    const copy = Uint32Array.from(index)
    const [remap, unique] = MeshoptSimplifier.compactMesh(copy)
    const p = new Float32Array(unique * 3)
    for (let v = 0; v < remap.length; v++)
      if (remap[v] !== 0xffffffff) for (let k = 0; k < 3; k++) p[3 * remap[v] + k] = position[3 * v + k]
    return { position: p, index: copy }
  }
  const lantern = new Pack()
  const list = []
  let before = 0,
    after = 0
  for (const part of parts) {
    const full = compact(part),
      light = compact(lighter(part))
    const box = bounds(Float32Array.from([...full.position, ...light.position]))
    const n = full.position.length / 3,
      m = light.position.length / 3
    const from = new Uint16Array(n * 8),
      to = new Uint16Array(m * 4)
    for (let v = 0; v < m; v++) for (let k = 0; k < 3; k++) to[4 * v + k] = quant(light.position[3 * v + k], k, box)
    for (let v = 0; v < n; v++) {
      let best = Infinity,
        near = 0
      for (let w = 0; w < m; w++) {
        let d = 0
        for (let k = 0; k < 3; k++) d += (full.position[3 * v + k] - light.position[3 * w + k]) ** 2
        if (d < best) { best = d; near = w }
      }
      for (let k = 0; k < 3; k++) {
        from[8 * v + k] = quant(full.position[3 * v + k], k, box)
        from[8 * v + 4 + k] = to[4 * near + k]
      }
    }
    before += full.index.length / 3
    after += light.index.length / 3
    list.push({
      name: part.name, kind: part.kind, ...box,
      full: { vertices: lantern.vertices(from, 16), index: lantern.triangles(full.index) },
      light: { vertices: lantern.vertices(to, 8), index: lantern.triangles(light.index) },
    })
  }
  // A small version for the sky at the end. Paper, frame and roof only.
  const far = { position: [], kind: [], index: [] }
  for (const [kind, budget] of [['paper', 12], ['bronze', 420], ['gold', 90]]) {
    const position = [],
      index = []
    for (const part of parts.filter((p) => p.kind === kind && !/chain|Bracket|Hook|Openwork|Bell|Tongue|filament/.test(p.name))) {
      let { position: p, index: t } = compact(lighter(part))
      if (kind === 'paper') {
        // Six flat panels, corner to corner.
        const quad = []
        for (let face = 0; face < 6; face++) {
          const at = face * 37 * 33
          quad.push([at, at + 36, at + 36 + 37 * 32, at + 37 * 32])
        }
        p = part.position
        t = Uint32Array.from(quad.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]))
      }
      const base = position.length / 3
      for (const v of p) position.push(v)
      for (const v of t) index.push(base + v)
    }
    const xyz = Float32Array.from(position)
    let light = Uint32Array.from(index)
    if (kind !== 'paper') light = MeshoptSimplifier.simplifySloppy(light, xyz, 3, null, budget * 3, 0.2)[0]
    const packed = compact({ position: xyz, index: light })
    const base = far.position.length / 3
    for (const v of packed.position) far.position.push(v)
    for (let v = 0; v < packed.position.length / 3; v++) far.kind.push(kind === 'paper' ? 1 : kind === 'gold' ? 2 : 0)
    for (const v of packed.index) far.index.push(base + v)
  }
  const box = bounds(far.position),
    n = far.kind.length,
    small = new Uint16Array(n * 4)
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 3; k++) small[4 * v + k] = quant(far.position[3 * v + k], k, box)
    small[4 * v + 3] = far.kind[v]
  }
  // Every shape the search tried for one chain link, in the order it tried them.
  const study = JSON.parse(readFileSync(new URL('./chain-search.json', import.meta.url)))
  const middle = parts.filter((p) => p.name.startsWith('Forged chain'))[8]
  const shapes = study.candidates.map((c) => link(middle, c))
  const all64 = Float32Array.from(shapes.flatMap((s) => [...s.position]))
  const centre = bounds(all64)
  const tried = new Uint16Array((all64.length / 3) * 4)
  for (let v = 0; v < all64.length / 3; v++) for (let k = 0; k < 3; k++) tried[4 * v + k] = quant(all64[3 * v + k], k, centre)
  console.log('lantern', before, '->', after, 'triangles in', list.length, 'parts, far version', far.index.length / 3)
  lantern.write('lantern.bin', {
    version: 1, before, after, parts: list,
    far: { ...box, vertices: lantern.vertices(small, 8), index: lantern.triangles(Uint32Array.from(far.index)) },
    trials: {
      ...centre, each: shapes[0].position.length / 3,
      vertices: lantern.vertices(tried, 8),
      index: lantern.triangles(Uint32Array.from(shapes[0].index)),
      plain: study.plain,
      loss: study.candidates.map((c) => Math.round(c.loss * 10) / 10),
    },
  })
}
