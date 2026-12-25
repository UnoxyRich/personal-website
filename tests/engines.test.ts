import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { unpackImport } from '../src/scene/imported.ts'
import { measure } from '../src/measure.ts'
import type { Part } from '../src/scene/geometry.ts'

const read = (path: string) => readFileSync(new URL('../public/koyo/' + path, import.meta.url))
const report = JSON.parse(read('imports.json').toString('utf8'))
test('Import records correspond to the two current lantern files', () => {
  for (const file of ['source.kyo', 'lantern.kyo'])
    assert.equal(createHash('sha256').update(read(file)).digest('hex'), report.files[file])
  assert.deepEqual(
    report.results.map((r: { name: string }) => r.name),
    ['Blender', 'Unreal Engine', 'Unity'],
  )
})

for (const [i, key] of ['blender', 'unreal', 'unity'].entries()) {
  test('Replay 72 silhouette checks from the ' + key + ' import', () => {
    const editor = report.results[i]
    function decode(variant: string) {
      const raw = gunzipSync(read('imports/' + key + '-' + variant + '.kyo'))
      const { count, position, material } = unpackImport(new Uint8Array(raw).buffer)
      assert.ok(position.every(Number.isFinite))
      assert.equal(count, variant === 'source' ? 40928 : 9864)
      assert.equal(count, editor[variant].triangles)
      assert.equal(new Set(material).size, editor[variant].materials)
      assert.equal(Math.max(...material), 2)
      // Re-index in batches to stay within the 16-bit index range.
      const parts: Part[] = []
      for (let j = 0; j < count; j += 20000) {
        const vertices = position.subarray(j * 9, (j + 20000) * 9)
        parts.push({
          name: variant,
          kind: 'bronze',
          position: vertices,
          index: Uint16Array.from({ length: vertices.length / 3 }, (_, n) => n),
        })
      }
      return parts
    }
    const actual = measure(decode('source'), decode('optimized'))
    assert.equal(actual.measurements.length, 72)
    assert.deepEqual(actual.measurements, editor.measurements)
    assert.equal(actual.minimum, editor.minimum)
    assert.equal(actual.average, editor.average)
    assert.equal((actual.average * 100).toFixed(2), '99.58')
  })
}
