import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { score, stops } from '../src/timeline.ts'

test('Hero starts in graphite, all four reading stops are rendered in color', () => {
  assert.equal(score(0).light, 0)
  for (const [i, p] of [0.145, ...stops.slice(1)].entries()) {
    const frame = score(p)
    assert.equal(frame.subject, i)
    assert.equal(frame.light, 1)
    assert.equal(frame.copy[i + 1], 1)
  }
  assert.equal(Math.max(...score(1).copy), 0)
})
test('A paused or reversed scroll keeps exactly the same in-between shapes', () => {
  const frames = Array.from({ length: 1001 }, (_, i) => score(i / 1000))
  for (let i = 1000; i >= 0; --i) {
    const at = score(i / 1000)
    assert.deepEqual(at, frames[i])
    assert.ok(at.copy.filter((v) => v > 0).length <= 1)
    if (i === 0) continue
    for (const channel of ['roof', 'approach', 'unfold', 'fan', 'settle', 'garden'] as const) {
      const delta = at[channel] - frames[i - 1][channel]
      assert.ok(delta >= 0 && delta < 0.016)
    }
  }
  for (const p of [0.27, 0.51, 0.78]) {
    assert.equal(score(p).light, 0)
    assert.equal(Math.max(...score(p).copy), 0)
  }
})
