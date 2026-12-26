import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Follow } from '../src/ui/follow.ts'
import { Pace } from '../src/ui/pace.ts'

// Replay a list of page movements, one per frame, and watch the camera.
function replay(moves: number[], rate = 60) {
  const follow = new Follow()
  let page = 0
  const at = [0, 0],
    lag: number[] = []
  for (const move of [...moves, ...new Array(rate * 2).fill(0)]) {
    page += move
    at.push(follow.step(page, 1 / rate))
    lag.push(page - at[at.length - 1])
  }
  const jerk = at.slice(2).map((v, i) => Math.abs(v - 2 * at[i + 1] + at[i]))
  return { at, page, lag: Math.max(...lag), jerk: Math.max(...jerk), end: follow }
}
const swipe = Array.from({ length: 60 }, (_, k) => Math.round(40 * Math.min(1, (k + 1) / 6) * Math.exp(-Math.max(0, k - 8) / 14)))
const wheel = Array.from({ length: 60 }, (_, k) => (k % 5 === 0 ? 100 : 0))

test('a touchpad stays under the fingers', () => {
  const { lag, page, end } = replay(swipe)
  assert.ok(lag < 110, `falls ${lag.toFixed(0)} px behind`)
  assert.equal(end.at, page)
  assert.ok(end.resting)
})

test('wheel steps become one glide', () => {
  const { jerk, at, page, end } = replay(wheel)
  // The page jumps by 100. The camera never changes its speed by more than a tenth of that.
  assert.ok(jerk < 10, `speed changes by ${jerk.toFixed(1)} px in one frame`)
  for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1] - 0.01, 'never runs backwards')
  assert.equal(end.at, page)
})

test('scrolling feels the same at 60 and 120 frames a second', () => {
  const slow = replay(wheel).at[70],
    fast = replay(wheel.flatMap((d) => [d, 0]), 120).at[140]
  assert.ok(Math.abs(slow - fast) < 45, `${slow} and ${fast}`)
})

test('slow screens get fewer pixels, calm ones get them back, up to what was measured', () => {
  const pace = new Pace()
  const run = (gap: number, seconds: number) => {
    for (let s = 0; s < seconds; s += gap / 1000) pace.tick(gap, gap / 1000)
  }
  run(33, 1.4)
  assert.equal(pace.scale, 1, 'loading does not count')
  run(33, 4)
  assert.ok(pace.scale < 0.85 && pace.scale >= 0.5)
  run(16.7, 60)
  assert.equal(pace.scale, 1)
  const weak = new Pace()
  weak.start(19)
  assert.ok(weak.scale > 0.7 && weak.scale < 0.85)
  const first = weak.scale
  for (let s = 0; s < 60; s += 0.0167) weak.tick(16.7, 0.0167)
  assert.equal(weak.scale, first)
})
