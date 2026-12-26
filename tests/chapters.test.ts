import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { bound, destination, dragTo, positionAt } from '../src/chapters.ts'
import { chapterAt, lastStop, loopEnd } from '../src/tour.ts'

test('Every page pixel has a distinct, reversible camera position, even beside a stop', () => {
  for (const range of [2033, 5297, 5616, 6307, 8409]) {
    const length = range / loopEnd
    let previous = -1
    for (let pixel = 0; pixel <= range; pixel++) {
      const p = positionAt(pixel, length)
      assert.ok(p > previous)
      assert.equal(Math.round(p * length), pixel)
      assert.equal(positionAt(pixel, length), p)
      previous = p
    }
    for (let i = 0; i <= loopEnd; i++) assert.equal(positionAt(Math.round(length * i), length), i)
    assert.equal(positionAt(-12, length), 0)
    assert.equal(positionAt(range + 12, length), loopEnd)
  }
})

test('Touch starts at the actual offset, stays proportional and can change direction anywhere', () => {
  for (const length of [304, 621, 780]) {
    for (const p of [0, 0.025, 0.24, 1.6, lastStop + 0.6]) {
      for (const delta of [1, 3, 18, 126, -271, 372, 1008, 0]) {
        const q = dragTo(p, delta, length)
        assert.equal(q, bound(p + delta / length))
        if (q > 0 && q < loopEnd) assert.ok(Math.abs(dragTo(q, -delta, length) - p) < 1e-12)
      }
    }
  }
})

test('Only explicit steps select stops and the last turn is reversible all the way to Blue Hour', () => {
  for (let i = 0; i < loopEnd; i++) {
    assert.equal(destination(i, 1), i + 1)
    assert.equal(destination(i + 0.999, 1), i + 1)
    assert.equal(destination(i + 0.001, -1), i)
    assert.equal(destination(i + 1, -1), i)
  }
  assert.equal(destination(0, -1), 0)
  assert.equal(destination(loopEnd, 1), loopEnd)
  assert.equal(chapterAt(loopEnd), 0)
})
