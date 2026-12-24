import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../src/scene/geometry.ts'
import { measure } from '../src/measure.ts'

const read = (file: string) => readFileSync(new URL('../public/koyo/' + file, import.meta.url))
const load = (file: string) => unpack(new Uint8Array(gunzipSync(read(file))).buffer)
const source = load('source.kyo')
const smaller = load('lantern.kyo')
const report = JSON.parse(read('measurements.json').toString())
test('Every pendant part retains its identity, material, pivot and valid triangles', () => {
  assert.deepEqual(source.view, smaller.view)
  assert.equal(source.parts.length, 76)
  assert.equal(smaller.parts.length, 76)
  for (const [i, a] of source.parts.entries()) {
    const b = smaller.parts[i]
    assert.equal(a.name, b.name)
    assert.equal(a.kind, b.kind)
    for (const mesh of [a, b]) {
      assert.ok(mesh.position.every(Number.isFinite))
      assert.ok(mesh.index.every((i) => i * 3 < mesh.position.length))
      assert.equal(mesh.index.length % 3, 0)
      assert.ok(mesh.index.length > 0)
    }
    assert.deepEqual(report.parts[i], { name: a.name, before: a.index.length / 3, after: b.index.length / 3 })
  }
  assert.equal(smaller.parts.filter((p) => p.name.startsWith('Forged chain')).length, 18)
  assert.equal(gunzipSync(read('courtyard.kyo')).length, 512 * 256 * 2)
})
test('Published reductions use like-for-like decoded and compressed meshes', () => {
  const stats = (filename: string) => ({
    triangles: load(filename).parts.reduce((s, p) => s + p.index.length / 3, 0),
    bytes: read(filename).length,
  })
  assert.deepEqual(stats('lantern.kyo'), report.optimized)
  assert.deepEqual(stats('source.kyo'), report.baseline)
  assert.equal(report.optimized.triangles, 9864)
  assert.equal(report.baseline.triangles, 40928)
  assert.equal((100 * (1 - report.optimized.triangles / report.baseline.triangles)).toFixed(1), '75.9')
  assert.equal((report.optimized.bytes / 1024).toFixed(1), '35.5')
  assert.equal((report.baseline.bytes / 1024).toFixed(1), '139.2')
})
test('Re-rasterizing the two delivered meshes reproduces every recorded silhouette comparison', () => {
  const stats = measure(source.parts, smaller.parts)
  assert.equal(stats.measurements.length, 72)
  assert.equal((100 * stats.minimum).toFixed(2), '99.44')
  assert.ok(stats.average > 0.995)
  assert.deepEqual(stats, report.silhouette)
})
