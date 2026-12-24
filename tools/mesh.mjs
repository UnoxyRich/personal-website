import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshoptSimplifier as mesh } from 'meshoptimizer'
await mesh.ready

export function reduce(folder, { name, parts, budget }) {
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
      if (source.length > goal * 70)
        [t] = mesh.simplifySloppy(source, xyz, 3, null, Math.min(source.length, 6 * goal), 0.65)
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
