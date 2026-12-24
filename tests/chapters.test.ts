import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Journey, WheelGesture, positions } from '../src/chapters.ts'

test('One wheel or trackpad impulse selects one stop, even with a long momentum tail', () => {
  const gate = new WheelGesture()
  let t = 0
  const events = [3, 6, 12, 26, 61, 84, 72, 58, 41, 19, 8, 4, 2, 1]
  assert.deepEqual(events.map((v) => gate.push(v, (t += 14))).filter(Boolean), [1])
  assert.equal(gate.push(-26, (t += 45)), -1)
  assert.equal(gate.push(-26, (t += 210)), -1)
})

test('Four deliberate steps reach the garden, with an optional fifth step into night', () => {
  const j = new Journey()
  for (const sign of [1, -1]) {
    for (const stop of (sign > 0 ? positions : positions.toReversed()).slice(1)) {
      j.step(sign, false)
      let frames = 0
      while (j.active && frames++ < 120) {
        const before = j.position
        j.tick(1 / 60, false)
        const amount = (j.position - before) * sign
        assert.ok(amount >= 0 && amount < 0.006)
      }
      assert.equal(j.position, stop)
    }
  }
})

test('You can hold the morph, turn back mid-gesture, and step instantly in reduced motion', () => {
  const j = new Journey()
  j.sync(positions[1])
  j.step(1, false)
  j.tick(0.6, false)
  const interim = j.position
  j.press(1, 300)
  j.tick(1, false)
  assert.equal(j.position, interim)
  j.release(1, false)
  j.step(-1, false)
  j.tick(0.05, false)
  assert.ok(j.position < interim)
  j.tick(2, false)
  assert.equal(j.position, positions[1])
  j.press(1, 450)
  j.drag(1, 378, 800)
  const dragged = j.position
  j.tick(0.1, false)
  assert.equal(j.position, dragged)
  j.release(1, false)
  j.tick(2, false)
  assert.equal(j.position, positions[2])
  j.step(1, true)
  assert.equal(j.position, positions[3])
})
