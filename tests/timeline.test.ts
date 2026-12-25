import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { openingFrame, finishAt } from '../src/timeline.ts'

test('The detail camera is opt-in and never interpolated into the tour', () => {
  assert.deepEqual(openingFrame().copy, [1, 0])
  assert.equal(openingFrame().inspection, false)
  assert.deepEqual(openingFrame(true).copy, [0, 1])
  assert.equal(openingFrame(true).inspection, true)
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
