import { writeFileSync } from 'node:fs'
import { grove } from '../../src/terrain/grove.ts'

// Our wireframe viewer stores triangle corners independently. Reuse a corner
// only if all six Float32 bit patterns match. Never reorder a triangle.
for (const [label, detail] of [
  ['Fine', 2],
  ['Far', 1],
]) {
  const { vertices, triangles } = grove(detail)
  const words = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length)
  const compact = new Uint32Array(words.length)
  const indices = new Uint32Array(vertices.length / 6)
  const ids = new Map()
  for (let i = 0; i < indices.length; i++) {
    const tuple = words.subarray(i * 6, i * 6 + 6)
    const key = tuple.join(',')
    if (!ids.has(key)) {
      compact.set(tuple, ids.size * 6)
      ids.set(key, ids.size)
    }
    indices[i] = ids.get(key)
  }
  if (!words.every((w, i) => w === compact[indices[Math.floor(i / 6)] * 6 + (i % 6)]))
    throw Error('Corner mismatch')
  const header = new Uint32Array([ids.size, indices.length])
  const bytes = Buffer.concat(
    [header, compact.subarray(0, ids.size * 6), indices].map((a) =>
      Buffer.from(a.buffer, a.byteOffset, a.byteLength),
    ),
  )
  writeFileSync(process.argv[2] + '/' + label + '.bytes', bytes)
  console.log(label, triangles, 'triangles,', indices.length, 'corners,', ids.size, 'distinct')
}
