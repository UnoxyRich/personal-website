import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { Eye, PLATE, plateLens, reflect, SEAT } from '../src/engine/eye.ts'
import { chapters, look, poses } from '../src/story.ts'

const screens = { laptop: [1440, 900, 2], wide: [2560, 1080, 1], tablet: [820, 1180, 2], phone: [390, 844, 2] } as const
const input = ([width, height, ratio]: readonly [number, number, number], more = {}) => ({ x: 0, y: 0, spin: 0, width, height, ratio, line: 0.5, loose: 1, still: false, ...more })

for (const [name, screen] of Object.entries(screens))
  test(`the camera never jumps on a ${name}`, () => {
    let before = look(0, input(screen)).lens
    let eye = before.eye.clone(),
      aim = before.aim.clone()
    for (let t = 0.002; t <= 10; t += 0.002) {
      const { lens } = look(t, input(screen))
      for (const v of [...lens.eye.toArray(), ...lens.aim.toArray(), lens.focal, ...lens.shift]) assert.ok(Number.isFinite(v), `t ${t}`)
      assert.ok(lens.eye.distanceTo(eye) < 0.35, `eye jumps at ${t.toFixed(3)}`)
      const turn = aim.clone().sub(eye).angleTo(lens.aim.clone().sub(lens.eye))
      assert.ok(turn < 0.05, `view swings at ${t.toFixed(3)}`)
      assert.ok(Math.abs(Math.log(lens.focal / before.focal)) < 0.12, `zoom jumps at ${t.toFixed(3)}`)
      eye = lens.eye.clone()
      aim = lens.aim.clone()
      before = { ...lens }
    }
  })

test('the opening and the comparison are the original camera', () => {
  for (const t of [0, 0.1, 7.2, 7.5, 7.8]) {
    const { lens } = look(t, input(screens.laptop))
    assert.ok(lens.eye.distanceTo(SEAT) < 1e-6)
    assert.deepEqual(lens.shift, plateLens(1.6).shift)
    assert.ok(Math.abs(lens.focal - plateLens(1.6).focal) < 1e-9)
  }
})

test('the pointer moves the real camera, and holding the line brings it back', () => {
  const eye = (more: object, t = 7.5) => look(t, input(screens.laptop, more)).lens.eye.clone()
  assert.ok(eye({ x: -1 }).distanceTo(eye({ x: 1 })) > 0.1)
  assert.ok(eye({ x: -1 }, 0.05).distanceTo(eye({ x: 1 }, 0.05)) > 0.1)
  assert.ok(eye({ x: 1, loose: 0 }).distanceTo(SEAT) < 1e-6)
  assert.ok(eye({ x: 1, still: true }).distanceTo(SEAT) < 1e-6)
})

test('the water always mirrors the live scene when it is on screen', () => {
  for (const t of [0, 0.5, 1.4, 5.9, 6.5, 7.5, 8.6, 9.5, 10]) assert.equal(look(t, input(screens.laptop)).mirror, 1, `t ${t}`)
})

test('the mirrored camera is the reflection of the real one', () => {
  const eye = new Eye(),
    twin = new Eye()
  const { lens } = look(7.5, input(screens.laptop, { x: 0.7 }))
  eye.set(lens, 1.6, 0.05)
  reflect(eye, twin, -0.453)
  assert.ok(Math.abs(twin.position.y - (2 * -0.453 - eye.position.y)) < 1e-6)
  // A point and its mirror image land on the same place of the two pictures.
  const p = new Vector3(0.2, 0.4, -3),
    q = new Vector3(0.2, 2 * -0.453 - 0.4, -3)
  const a = p.clone().applyMatrix4(twin.matrixWorldInverse).applyMatrix4(twin.projectionMatrix)
  const b = q.clone().applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix)
  assert.ok(a.distanceTo(b) < 1e-6)
})

test('the lantern stays in the picture on every screen', () => {
  for (const [width, height] of Object.values(screens)) {
    const aspect = width / height
    const { focal, shift } = plateLens(aspect)
    const x = (focal / aspect) * (0.798 / 4.78) + shift[0]
    assert.ok(Math.abs(x) < 0.95, `${width}x${height}`)
  }
  assert.ok(Math.abs(PLATE.aspect - 4272 / 2880) < 1e-12)
})

test('every light is back on before the seat is reached, and the end is evening', () => {
  assert.deepEqual(look(6, input(screens.laptop)).lights, [1, 1, 1, 1])
  assert.ok(look(5.12, input(screens.laptop)).lights.every((v) => v < 0.01))
  assert.equal(look(10, input(screens.laptop)).evening, 1)
  assert.equal(look(8.5, input(screens.laptop)).evening, 0)
})

test('readers who prefer less motion get one pose per chapter', () => {
  assert.equal(poses.length, chapters.length)
  poses.forEach((t, i) => assert.equal(Math.floor(t), i))
})

test('every chapter has room to scroll', () => {
  chapters.forEach((c, i) => assert.ok(c.length - (i === chapters.length - 1 ? 1 : 0) >= 0.7, c.id))
})

test('reveals, shadows, pixel reconstruction and the comparison hand off continuously', () => {
  for (const screen of [screens.laptop, screens.phone]) {
    const state = input(screen)
    function channels(t: number) {
      const v = look(t, state)
      return [
        v.mask, v.shell, v.cutaway, v.dark, v.glow, v.lines, v.cull, v.paint, v.open, v.settle,
        v.real, v.wire, ...v.lights, v.evening, v.mirror, ...v.scrim, v.hush, v.rise,
        v.quarter ? 1 - v.fullShare : 0, Math.max(0, v.split), v.beam, v.shafts, v.ask,
        v.trials / 66, v.crown, v.dock, v.lift,
      ]
    }
    let last = channels(0)
    for (let i = 1; i <= 10000; i++) {
      const now = channels(i / 1000)
      now.forEach((v, j) => assert.ok(Math.abs(v - last[j]) < 0.02, `channel ${j} jumps at ${i / 1000}`))
      last = now
    }
  }
})
