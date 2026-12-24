import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { score, stops } from '../src/timeline.ts'

test('Blue Hour opens in color, inspects one pendant, then completes a full orbit', () => {
  const hero = score(0)
  assert.equal(hero.opening, 1)
  assert.equal(hero.light, 1)
  assert.equal(hero.copy[0], 1)
  assert.equal(hero.subject, -1)
  for (const [i, p] of stops.entries()) {
    const frame = score(p)
    assert.equal(frame.subject, i)
    assert.equal(frame.copy[i + 1], 1)
    assert.equal(frame.opening, 0)
    assert.equal(frame.arrival, 1)
    if (i === 1) assert.equal(frame.light, 0)
    else assert.ok(frame.light > 0.96)
  }
  assert.ok(Math.abs(score(1).yaw - 2 * Math.PI) < 1e-9)
  assert.equal(score(stops[2]).close, 1)
  assert.equal(score(1).close, 0)
})

test('Camera, wireframe reveal and type are reversible with no jumps or doubled passages', () => {
  const frames = Array.from({ length: 1001 }, (_, i) => score(i / 1000))
  for (let i = 1000; i >= 0; i--) {
    const at = score(i / 1000)
    assert.deepEqual(at, frames[i])
    assert.ok(at.copy.filter((v) => v > 0).length <= 1)
    if (i === 0) continue
    const previous = frames[i - 1]
    assert.ok(at.yaw >= previous.yaw)
    assert.ok(at.opening <= previous.opening)
    for (const channel of [
      'distance',
      'zoom',
      'arrival',
      'opening',
      'yaw',
      'pitch',
      'light',
      'close',
      'targetY',
    ] as const)
      assert.ok(Math.abs(at[channel] - previous[channel]) < 0.017, channel + ' jumped at ' + i)
  }
})
