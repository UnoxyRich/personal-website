import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { score, finishAt } from '../src/timeline.ts'

test('One flight lands on a single fully labeled inspection', () => {
  assert.deepEqual(score(0).copy, [1, 0])
  assert.deepEqual(score(1).copy, [0, 1])
  assert.equal(score(0).travel, 0)
  assert.equal(score(1).travel, 1)
  assert.equal(score(1).arrival, 1)
  assert.ok(Math.abs(score(1).distance - 0.86) < 1e-7)
  assert.ok(score(0.35).yaw < -0.2)
  assert.ok(score(1).yaw - score(0.35).yaw > 0.74)
})

test('Camera motion retraces every position, with no abrupt jumps or doubled passages', () => {
  const frames = Array.from({ length: 1001 }, (_, i) => score(i / 1000))
  for (let i = 1000; i >= 0; i--) {
    const f = score(i / 1000)
    assert.deepEqual(f, frames[i])
    assert.ok(f.copy.filter((v) => v > 0).length <= 1)
    if (!i) continue
    const last = frames[i - 1]
    assert.ok(f.travel >= last.travel)
    for (const key of ['distance', 'travel', 'arrival', 'yaw', 'pitch', 'bank', 'targetY'] as const)
      assert.ok(Math.abs(f[key] - last[key]) < 0.006, key + ' jumped at ' + i)
  }
})

test('The material automatically cycles to full wireframe and back without another scroll', () => {
  assert.equal(finishAt(0), 1)
  assert.equal(finishAt(5.8), 0)
  assert.equal(finishAt(10.5), 1)
  for (let i = 1; i <= 1100; i++) {
    const t = i / 100
    assert.ok(Math.abs(finishAt(t) - finishAt(t - 0.01)) < 0.006)
    assert.ok(Math.abs(finishAt(t) - finishAt(t + 11)) < 1e-10)
  }
})
