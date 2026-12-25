// Read back indexed triangles from three separate editors. Index reordering,
// welding and normal splits are permitted. Positions, scale and triangle
// membership have to survive, in metres, before we measure any silhouettes.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { unpack } from '../../src/scene/geometry.ts'
import { measure } from '../../src/measure.ts'

const [assets, reports, output] = process.argv.slice(2)
const editors = { blender: 'Blender', unreal: 'Unreal Engine', unity: 'Unity' }
const variants = { source: 'source.kyo', optimized: 'lantern.kyo' }
mkdirSync(join(output, 'imports'), { recursive: true })
const originals = {}
const surfaces = {}
const files = {}
for (const [label, filename] of Object.entries(variants)) {
  const data = readFileSync(join(assets, filename))
  files[filename] = createHash('sha256').update(data).digest('hex')
  const { parts } = unpack(new Uint8Array(gunzipSync(data)).buffer)
  const result = []
  surfaces[label] = []
  for (const part of parts) {
    const { position: p, index } = part
    const tag = ['bronze', 'gold', 'paper'].indexOf(part.kind)
    assert.ok(tag >= 0)
    for (let n = 0; n < index.length; n += 3) surfaces[label].push(tag)
    for (const i of index) result.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
  }
  originals[label] = Float32Array.from(result)
}

const tolerance = 1e-6
const permutations = [
  [0, 3, 6],
  [0, 6, 3],
  [3, 0, 6],
  [3, 6, 0],
  [6, 3, 0],
  [6, 0, 3],
]
function sameTriangle(a, j, b, k) {
  return permutations.some((order) => {
    for (let i = 0; i < 9; i++)
      if (Math.abs(a[j + i] - b[k + order[Math.floor(i / 3)] + (i % 3)]) > tolerance) return false
    return true
  })
}
function verify(original, copy, regions) {
  const tags = new Uint8Array(copy.length / 9)
  assert.equal(copy.length, original.length)
  assert.ok(copy.every(Number.isFinite))
  // Bin by centroid along the longest axis, including neighbouring bins
  // so coordinates a few floating-point units apart still compare.
  const bin = (v, k) => Math.floor((v[k + 1] + v[k + 4] + v[k + 7]) / (3 * tolerance))
  const candidates = new Map()
  for (let k = 0; k < original.length; k += 9) {
    const id = bin(original, k)
    if (!candidates.has(id)) candidates.set(id, new Set())
    candidates.get(id).add(k)
  }
  for (let k = 0; k < copy.length; k += 9) {
    const id = bin(copy, k)
    let match = false
    search: for (const index of [id, id - 1, id + 1]) {
      const group = candidates.get(index)
      if (!group) continue
      for (const ref of group) {
        if (!sameTriangle(copy, k, original, ref)) continue
        tags[k / 9] = regions[ref / 9]
        group.delete(ref)
        match = true
        break search
      }
    }
    assert.ok(match, 'Unmatched triangle ' + k / 9 + ' at ' + copy.slice(k, k + 9).join(', '))
  }
  return tags
}
const results = []
for (const [id, name] of Object.entries(editors)) {
  const { version, source, optimized } = JSON.parse(readFileSync(join(reports, id + '.json'), 'utf8'))
  function read(label, expected) {
    const position = new Float32Array(
      new Uint8Array(readFileSync(join(reports, id + '-' + label + '.tri'))).buffer,
    )
    assert.equal(position.length, expected.triangles * 9)
    const tags = verify(originals[label], position, surfaces[label])
    // Preserve the triangle order and coordinates read from the editor.
    // Attach just one surface ID per face for the optional WebGL inspector.
    const header = Buffer.alloc(8)
    header.writeUInt32LE(1)
    header.writeUInt32LE(tags.length, 4)
    const bytes = Buffer.concat([header, Buffer.from(position.buffer), tags])
    writeFileSync(join(output, 'imports', id + '-' + label + '.kyo'), gzipSync(bytes, { level: 9 }))
    const index = Uint32Array.from({ length: position.length / 3 }, (_, i) => i)
    return [{ index, position }]
  }
  console.log('Checking ' + name + ' ' + version)
  const { resolution, measurements, minimum, average } = measure(
    read('source', source),
    read('optimized', optimized),
  )
  console.log(name, source.triangles, optimized.triangles, measurements.length, average, minimum)
  results.push({ name, version, source, optimized, resolution, average, minimum, measurements })
}
const report = {
  asset: 'Kōyō · hanging lantern',
  exchange: 'FBX, one static mesh with three material groups per variant',
  scope:
    'Triangle counts from native editor imports. Two-sided orthographic silhouettes computed from the read-back triangle positions. These checks measure geometry only. Frame times, shading and platform builds were not tested by this comparison.',
  verification:
    'One-to-one triangle correspondence allowing reordering and reversed winding. Each XYZ coordinate must agree within the stated tolerance after converting handedness and units to Y-up metres.',
  coordinateToleranceMetres: tolerance,
  files,
  results,
}
writeFileSync(join(output, 'imports.json'), JSON.stringify(report, null, 2) + '\n')
