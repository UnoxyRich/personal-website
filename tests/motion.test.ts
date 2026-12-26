import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Follow } from '../src/ui/follow.ts'
import { Pace } from '../src/ui/pace.ts'

// Replay a list of page movements, one per frame, and watch the camera.
function replay(moves: number[], rate = 60, events = false) {
  const follow = new Follow()
  let page = 0
  const at = [0, 0],
    lag: number[] = []
  for (const move of [...moves, ...new Array(rate * 2).fill(0)]) {
    page += move
    // A Mac reports the notches of a mouse in multiples of 4.000244.
    if (events && move) follow.wheel({ deltaY: (move / 4) * 4.000244140625, deltaMode: 0 })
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
  assert.ok(jerk < 3, `speed changes by ${jerk.toFixed(1)} px in one frame`)
  for (let i = 1; i < at.length; i++) assert.ok(at[i] >= at[i - 1] - 0.01, 'never runs backwards')
  assert.equal(end.at, page)
})

// Notches as real mice send them: strong ones, slow ones, and the tiny first ones of a Mac.
const notched = { strong: [100, 5], slow: [100, 20], 'small on a Mac': [12, 14], 'tiny on a Mac': [4, 18] } as const
for (const [name, [size, every]] of Object.entries(notched))
  test(`a notched wheel does not jolt: ${name}`, () => {
    const { at, jerk, page, end } = replay(Array.from({ length: 160 }, (_, k) => (k % every === 0 ? size : 0)), 60, name.includes('Mac'))
    assert.ok(jerk < size * 0.022, `speed changes by ${((100 * jerk) / size).toFixed(1)}% of a notch in one frame`)
    // While the wheel keeps turning the camera never comes to a stop between two notches.
    const speeds = at.slice(1).map((v, i) => v - at[i]).slice(60, 150)
    assert.ok(Math.min(...speeds) > 0.25 * Math.max(...speeds), `slows from ${Math.max(...speeds).toFixed(2)} to ${Math.min(...speeds).toFixed(2)}`)
    assert.equal(end.at, page)
  })

test('a touchpad is never taken for a mouse, a notched wheel always is', () => {
  const touchpad = new Follow(),
    mouse = new Follow()
  for (const deltaY of [1, 3, 8, 22, 41, 17]) touchpad.wheel({ deltaY, deltaMode: 0 })
  mouse.wheel({ deltaY: 12.000732421875, deltaMode: 0 })
  // The stiff spring covers most of a move within six frames, the loose one starts gently.
  const reach = (follow: Follow) => Array.from({ length: 6 }, (_, k) => follow.step((k + 1) * 10, 1 / 60)).at(-1)!
  assert.ok(reach(touchpad) > 25)
  assert.ok(reach(mouse) < 16)
})

test('scrolling feels the same at 60 and 120 frames a second', () => {
  const slow = replay(wheel).at[70],
    fast = replay(wheel.flatMap((d) => [d, 0]), 120).at[140]
  assert.ok(Math.abs(slow - fast) < 45, `${slow} and ${fast}`)
})

// Frames that arrive every so many milliseconds, with a picture that takes this long to draw.
function run(pace: Pace, gap: number, seconds: number, levels = 2, cost = gap) {
  const changes: string[] = []
  for (let s = 0; s < seconds; s += gap / 1000) changes.push(pace.tick(gap, gap / 1000, levels, () => cost))
  return changes.filter((c) => c !== 'none')
}

test('late frames lower the size, then the level, and calm brings the size back', () => {
  const pace = new Pace()
  assert.deepEqual(run(pace, 33, 1.4), [], 'loading does not count')
  assert.ok(run(pace, 33, 5).includes('size'))
  assert.ok(pace.scale < 0.85)
  run(pace, 16.7, 60)
  assert.equal(pace.scale, 1)
  assert.ok(run(new Pace(), 50, 30).includes('level'))
  assert.ok(!run(new Pace(), 50, 30, 0).includes('level'), 'nothing below the lightest level')
})

test('the size never grows past what the first measurement allowed', () => {
  const pace = new Pace()
  pace.start(Pace.fit(19))
  const first = pace.scale
  assert.ok(first > 0.7 && first < 0.85)
  run(pace, 16.7, 60)
  assert.equal(pace.scale, first)
  assert.equal(Pace.fit(4), 1)
})

test('a browser that only shows 30 frames a second keeps its full quality', () => {
  const pace = new Pace()
  assert.deepEqual(run(pace, 33.3, 60, 2, 8), ['size', 'size'], 'one try with a smaller picture, then back')
  assert.equal(pace.scale, 1)
  // Back at 60, a picture that really is too slow still gets smaller.
  run(pace, 16.7, 10, 2, 8)
  run(pace, 33.3, 5, 2, 30)
  assert.ok(pace.scale < 0.85)
})

test('a slow graphics card is not taken for a slow browser', () => {
  const pace = new Pace()
  const work = () => 36 * pace.scale ** 2
  let late = 0,
    frames = 0
  for (let s = 0; s < 40; ) {
    const gap = 16.7 * Math.ceil(work() / 16.7)
    pace.tick(gap, gap / 1000, 2, work)
    s += gap / 1000
    if (s < 12) continue
    frames++
    if (gap > 24) late++
  }
  assert.ok(late / frames < 0.15, `${((100 * late) / frames).toFixed(0)}% late`)
})
