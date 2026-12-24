import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { MeshoptSimplifier as mesh } from 'meshoptimizer'
await mesh.ready
const [folder, destination, ...keys] = process.argv.slice(2)
mkdirSync(destination, { recursive: true })

function shell(meta, folder) {
  // Preserve range discontinuities at nearby objects but stop very distant
  // silhouettes from turning into stretched slivers as the camera moves.
  const z = new Float32Array(new Uint8Array(readFileSync(join(folder, 'z.raw'))).buffer)
  const positive = Array.from(z)
    .filter((v) => v > 0 && v < 1e5)
    .sort((a, b) => a - b)
  const near = positive[Math.floor(0.025 * positive.length)]
  const far = Math.min(near * 12, positive[positive.length - 1])
  const { cols, rows } = meta
  let inv = Float32Array.from(z, (n) => near / Math.max(near, Math.min(n, far)))
  for (let pass = 0; pass < 4; pass++) {
    const prev = inv
    inv = prev.map((n, i) => {
      const left = pass % 2 ? i - cols : i % cols === 0 ? i : i - 1
      const right = pass % 2 ? i + cols : i % cols === cols - 1 ? i : i + 1
      return (2 * n + (prev[left] ?? n) + (prev[right] ?? n)) * 0.25
    })
  }
  return { near, values: Uint16Array.from(inv, (v) => Math.round(v * 65535)) }
}

function reduce(folder, { name, parts, budget }) {
  const file = readFileSync(join(folder, name + '.bin'))
  const vertices = []
  const index = []
  const weight = parts.reduce((sum, [, t]) => sum + Math.pow(t, 0.77), 0)
  let offset = 0
  for (const [nv, nt] of parts) {
    const xyz = new Float32Array(file.buffer, file.byteOffset + offset, nv * 3)
    const source = new Uint32Array(file.buffer, file.byteOffset + offset + 12 * nv, nt * 3)
    offset += (nt + nv) * 12
    const goal = Math.max(8, Math.round((budget * Math.pow(nt, 0.77)) / weight)) * 3
    let t = source
    if (source.length > goal) {
      // Collapse tiny dense trims first. Keep separate objects separate,
      // including hinges, posts, and the ribs of the nightfall parasol.
      if (source.length > goal * 40)
        [t] = mesh.simplifySloppy(source, xyz, 3, null, Math.min(source.length, 4 * goal), 0.65)
      if (t.length > goal) [t] = mesh.simplify(t, xyz, 3, goal, 0.045, ['Permissive', 'Prune'])
      if (!t.length || t.length > goal * 1.7) {
        const [small] = mesh.simplifySloppy(source, xyz, 3, null, goal, 0.34)
        if (small.length) t = small
      }
    }
    if (!t.length) continue
    const first = vertices.length / 3
    const [remap, count] = mesh.compactMesh(t)
    vertices.length += 3 * count
    remap.forEach((n, i) => {
      if (n === 0xffffffff) return
      for (let j = 0; j < 3; j++) vertices[(first + n) * 3 + j] = xyz[i * 3 + j]
    })
    for (const n of t) index.push(first + n)
  }
  if (vertices.length / 3 > 65535 || !index.length || file.byteLength !== offset)
    throw Error(name + ' size ' + vertices.length / 3)
  const low = [Infinity, Infinity, Infinity],
    high = low.map(() => -Infinity)
  vertices.forEach((v, i) => {
    low[i % 3] = Math.min(low[i % 3], v)
    high[i % 3] = Math.max(high[i % 3], v)
  })
  const step = high.map((v, i) => (v - low[i]) / 65535)
  const pos = Uint16Array.from(vertices, (v, i) => Math.round((v - low[i % 3]) / (step[i % 3] || 1)))
  return { name, low, step, pos, idx: Uint16Array.from(index) }
}

for (const key of keys) {
  const dir = join(folder, key)
  const { frame, background, cols, rows, objects } = JSON.parse(readFileSync(join(dir, 'scene.json')))
  const chunks = []
  let cursor = 0
  function append(values) {
    const offset = cursor
    chunks.push(Buffer.from(values.buffer))
    cursor += values.byteLength
    return offset
  }
  const { near, values } = shell({ cols, rows }, dir)
  append(values)
  const shapes = objects.map((group) => {
    const { name, low, step, pos, idx } = reduce(dir, group)
    return {
      name,
      input: group.parts.reduce((n, [, t]) => n + t, 0),
      low,
      step,
      count: pos.length / 3,
      size: idx.length,
      offset: append(pos),
      start: append(idx),
    }
  })
  const info = Buffer.from(JSON.stringify({ version: 1, frame, background, cols, rows, near, shapes }))
  const header = Buffer.alloc(4)
  header.writeUInt32LE(info.length)
  const packed = gzipSync(Buffer.concat([header, info, Buffer.alloc(-info.length & 3), ...chunks]), {
    level: 9,
  })
  writeFileSync(join(destination, key + '.kyo'), packed)
  console.log(key, packed.length, shapes.map((s) => s.name + ' ' + s.size / 3).join(', '))
}
