import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { unpack } from '../src/scene/geometry.ts'

const read = (file: string) => readFileSync(new URL('../public/koyo/' + file, import.meta.url))
const data = JSON.parse(read('metal.json').toString('utf8'))

test('Metal timings are for the indexed Kōyō lantern pair and all 64 instances rendered', () => {
  for (const [i, file] of ['source.kyo', 'lantern.kyo'].entries()) {
    const model = i === 0 ? data.source : data.optimized
    const archive = read(file)
    assert.equal(createHash('sha256').update(archive).digest('hex'), data.files[file])
    const { parts } = unpack(new Uint8Array(gunzipSync(archive)).buffer)
    assert.equal(
      parts.reduce((n, p) => n + p.position.length / 3, 0),
      model.vertices,
    )
    assert.equal(
      parts.reduce((n, p) => n + p.index.length / 3, 0),
      model.triangles,
    )
    assert.equal(data.coverage[i].length, data.instances)
    assert.ok(data.coverage[i].every((n: number) => n > 500 && n < 240 * 135))
  }
})

test('Recalculate median and 95th percentile of every measured GPU run and the pooled comparison', () => {
  const pairs: number[][] = data.pairsNs
  assert.equal(data.trials.length, 5)
  assert.equal(pairs.length, 5 * 6 * 72)
  assert.ok(pairs.every((p) => p.length === 2 && p.every((x) => Number.isInteger(x) && x > 0)))
  for (const [column, key] of ['source', 'optimized'].entries()) {
    const check = (values: number[], expected: { samples: number; medianNs: number; p95Ns: number }) => {
      const n = values.length
      const sorted = values.slice().sort((a, b) => a - b)
      assert.equal(n, expected.samples)
      assert.equal((sorted[n / 2] + sorted[n / 2 - 1]) / 2, expected.medianNs)
      assert.equal(sorted[Math.ceil(n * 0.95) - 1], expected.p95Ns)
    }
    const values = pairs.map((pair) => pair[column])
    check(values, data[key])
    for (const [i, trial] of data.trials.entries()) check(values.slice(i * 432, (i + 1) * 432), trial[key])
  }
})
