import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Journey, WheelGesture } from '../src/chapters.ts'

test('One wheel or trackpad impulse selects one stop, even with a long momentum tail', () => {
  const gate = new WheelGesture()
  let t = 0
  const events = [3, 6, 12, 26, 61, 84, 72, 58, 41, 19, 8, 4, 2, 1]
  assert.deepEqual(events.map((v) => gate.push(v, (t += 14))).filter(Boolean), [1])
  assert.equal(gate.push(-26, (t += 45)), -1)
  assert.equal(gate.push(-26, (t += 210)), -1)
})

test('A single gesture advances one wide scene and its reverse returns to the opening', () => {
  const j = new Journey()
  for (const sign of [1, -1]) {
    j.step(sign, false)
    let frames = 0
    while (j.active && frames++ < 135) {
      const before = j.position
      if (frames === 39) j.step(sign, false)
      j.tick(1 / 60, false)
      const amount = (j.position - before) * sign
      assert.ok(amount >= 0 && amount < 0.013)
    }
    assert.equal(j.position, sign === 1 ? 1 : 0)
    assert.ok(frames > 95 && frames < 106)
  }
})

test('The flight can pause, reverse mid-gesture, and skip motion on demand', () => {
  const j = new Journey()
  j.step(1, false)
  j.tick(0.8, false)
  const interim = j.position
  j.press(1, 300)
  j.tick(1, false)
  assert.equal(j.position, interim)
  j.release(1, false)
  j.step(-1, false)
  j.tick(0.05, false)
  assert.ok(j.position < interim)
  j.tick(3, false)
  assert.equal(j.position, 0)
  j.press(1, 450)
  j.drag(1, 378, 800)
  const dragged = j.position
  j.tick(0.1, false)
  assert.equal(j.position, dragged)
  j.release(1, false)
  j.tick(3, false)
  assert.equal(j.position, 1)
  j.step(-1, true)
  assert.equal(j.position, 0)
})

test('Eight short gestures explore the entire route and eight return to Blue Hour', () => {
  const path = new Journey()
  for (const direction of [1, -1]) {
    for (let i = 1; i <= 8; i++) {
      path.step(direction, false)
      const expected = direction === 1 ? i : 8 - i
      for (let n = 0; n < 175 && path.active; n++) {
        const before = path.position
        path.tick(1 / 60, false)
        const d = (path.position - before) * direction
        assert.ok(d >= 0 && d <= 0.014)
      }
      assert.equal(path.position, expected)
      assert.equal(path.active, false)
    }
    path.step(direction, false)
    assert.equal(path.position, direction === 1 ? 8 : 0)
  }
})

test('A fast swipe on a cold connection preserves the whole move on release', () => {
  const j = new Journey()
  for (const [start, end] of [
    [0, 1],
    [1, 0],
    [6, 7],
  ]) {
    j.sync(start)
    j.press(12, 250)
    j.drag(12, 250 - 450 * (end - start), 820, () => false)
    assert.equal(j.position, start)
    j.release(12, false)
    assert.equal(j.destination, end)
    j.tick(0.84, false)
    assert.ok(Math.abs(j.position - (start + end) / 2) < 1e-6)
    j.tick(1, false)
    assert.equal(j.position, end)
  }
})

test('The return turn keeps its own direction and ends exactly at the opening without a tenth scroll stop', () => {
  const path = new Journey()
  path.sync(8)
  path.step(1, false)
  assert.equal(path.position, 8)
  assert.equal(path.active, false)
  path.replay(false)
  assert.equal(path.destination, 9)
  path.tick(0.84, false)
  assert.ok(Math.abs(path.position - 8.5) < 1e-6)
  path.step(-1, false)
  assert.equal(path.destination, 8)
  path.tick(2, false)
  assert.equal(path.position, 8)
  path.replay(false)
  path.tick(1.67, false)
  assert.ok(path.position > 8.999)
  path.tick(0.03, false)
  assert.equal(path.position, 0)
  assert.equal(path.active, false)
  path.sync(7.94)
  path.replay(false)
  path.tick(1, false)
  assert.equal(path.position, 8)
  assert.equal(path.destination, 9)
  path.tick(2, false)
  assert.equal(path.position, 0)
  path.sync(8)
  path.replay(true)
  assert.equal(path.position, 0)
  assert.equal(path.active, false)
})
