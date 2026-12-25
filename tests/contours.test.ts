import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Vector3 } from 'three'
import { unpackSpace } from '../src/scene/space.ts'
import { correspond } from '../src/scene/correspondence.ts'
import { route } from '../src/tour.ts'

const names = ['paper', 'crest', 'veranda-lamp', 'andon', 'tea', 'copper', 'gold', 'parasol']
const subjects = route.slice(1).map((id) => {
  const file = new URL('../public/koyo/views/' + id + '.kyo', import.meta.url)
  const { subject } = unpackSpace(new Uint8Array(gunzipSync(readFileSync(file))).buffer)
  assert.ok(subject)
  return subject
})
test('Every garden handoff reuses the same vertices and indices in reverse', () => {
  assert.deepEqual(
    subjects.map((s) => s.name),
    names,
  )
  for (let i = 0; i < subjects.length - 1; i++) {
    const a = subjects[i],
      b = subjects[i + 1]
    const forward = correspond(a, b),
      reverse = correspond(b, a)
    assert.equal(forward.index!.count, 48 * 176 * 6)
    assert.deepEqual(forward.index!.array, reverse.index!.array)
    for (const [key, other, subject] of [
      ['position', 'destination', a],
      ['destination', 'position', b],
    ] as const) {
      const p = forward.getAttribute(key)
      assert.deepEqual(p.array, reverse.getAttribute(other).array)
      assert.ok(p.array.every(Number.isFinite))
      const center = new Vector3(...subject.center)
      const at = (i: number) => new Vector3().fromBufferAttribute(p, i)
      const edges = []
      for (let j = 0; j < 49; j++) {
        const start = 169 * j
        assert.ok(at(start).equals(at(start + 168)))
        assert.ok(at(169 * 49 + j * 9).equals(at(169 * 49 + j * 9 + 8)))
        for (let k = start; k < start + 168; k++) {
          assert.ok(at(k).distanceTo(center) < 0.78 * subject.span)
          edges.push(at(k).distanceTo(at(k + 1)) / subject.span)
          if (j) edges.push(at(k).distanceTo(at(k - 169)) / subject.span)
        }
      }
      assert.ok(Math.max(...edges) < 0.16, subject.name + ' has a stretched connection')
      assert.ok(
        edges.filter((d) => d > 0.001).length > 0.84 * edges.length,
        subject.name + ' lost surface area',
      )
    }
    forward.dispose()
    reverse.dispose()
  }
})
