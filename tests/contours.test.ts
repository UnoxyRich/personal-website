import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpackSpace } from '../src/scene/space.ts'
import { travel, leafTurn } from '../src/scene/garden-rail.ts'
import { correspond } from '../src/scene/correspondence.ts'
import { route } from '../src/tour.ts'

const names = ['paper', 'crest', 'veranda-lamp', 'andon', 'tea', 'copper', 'gold', 'parasol']
const scenes = route.slice(1).map((id) => {
  const file = new URL('../public/koyo/views/' + id + '.kyo', import.meta.url)
  const { subject, frame } = unpackSpace(new Uint8Array(gunzipSync(readFileSync(file))).buffer)
  assert.ok(subject)
  return { subject, frame, id }
})
const subjects = scenes.map((s) => s.subject)
test('Every garden handoff reuses the same vertices and indices in reverse', () => {
  assert.deepEqual(
    subjects.map((s) => s.name),
    names,
  )
  for (let i = 0; i < subjects.length - 1; i++) {
    const a = subjects[i],
      b = subjects[i + 1]
    const forward = correspond(a, b),
      reverse = correspond(b, a)
    assert.equal(forward.index!.count, 48 * 176 * 6)
    assert.deepEqual(forward.index!.array, reverse.index!.array)
    for (const [key, other, subject] of [
      ['position', 'destination', a],
      ['destination', 'position', b],
    ] as const) {
      const p = forward.getAttribute(key)
      assert.deepEqual(p.array, reverse.getAttribute(other).array)
      assert.ok(p.array.every(Number.isFinite))
      const center = new Vector3(...subject.center)
      const at = (i: number) => new Vector3().fromBufferAttribute(p, i)
      const edges = []
      for (let j = 0; j < 49; j++) {
        const start = 169 * j
        assert.ok(at(start).equals(at(start + 168)))
        assert.ok(at(169 * 49 + j * 9).equals(at(169 * 49 + j * 9 + 8)))
        for (let k = start; k < start + 168; k++) {
          assert.ok(at(k).distanceTo(center) < 0.78 * subject.span)
          edges.push(at(k).distanceTo(at(k + 1)) / subject.span)
          if (j) edges.push(at(k).distanceTo(at(k - 169)) / subject.span)
        }
      }
      assert.ok(Math.max(...edges) < 0.16, subject.name + ' has a stretched connection')
      assert.ok(
        edges.filter((d) => d > 0.001).length > 0.84 * edges.length,
        subject.name + ' lost surface area',
      )
    }
    forward.dispose()
    reverse.dispose()
  }
})

const aspects = [0.36, 0.455, 0.75, 1, 1.65, 2.13, 2.5]
const pointers = [
  [-1, 1],
  [0, 0],
  [0.61, 0.28],
  [1, -1],
]
function pose(i: number, phase: number, aspect: number, x: number, y: number, outer = false) {
  const { frame, id, subject } = scenes[i]
  const eye = new PerspectiveCamera()
  const pivot = new Vector3(...subject.center)
  const distance = travel(eye, id, frame, subject, { phase, aspect, x, y, time: 3 }, outer)
  return { eye, distance, pivot, screen: pivot.clone().project(eye) }
}

test('All camera pairs lock both lenses to a common pivot for the entire mesh exchange', () => {
  for (let i = 0; i < scenes.length - 1; i++) {
    for (const aspect of aspects)
      for (const [x, y] of pointers)
        for (const t of [0.295, 0.372, 0.5, 0.628, 0.705]) {
          const ref = pose(i, t, aspect, x, y)
          for (const outer of [false, true])
            for (const j of [0, 1]) {
              const { screen, eye, distance, pivot } = pose(i + j, t - j, aspect, x, y, outer)
              const name = scenes[i + j].id + ' at ' + t + ' aspect ' + aspect
              assert.ok(Math.hypot(screen.x - ref.screen.x, screen.y - ref.screen.y) < 1e-6, name)
              assert.ok(
                Math.abs(screen.x) < 0.11 && Math.abs(screen.y) < 0.18 && Math.abs(screen.z) < 1,
                name,
              )
              assert.ok(Math.abs(distance + pivot.applyMatrix4(eye.matrixWorldInverse).z) < 1e-6, name)
            }
        }
  }
})

test('The camera travels around every pivot in 3D and remains continuous at each stop', () => {
  for (let i = 0; i < scenes.length; i++)
    for (const ratio of aspects) {
      const { eye, pivot, screen } = pose(i, 0, ratio, 0.3, -0.4)
      assert.ok(screen.toArray().every(Number.isFinite))
      for (const dir of [-1, 1]) {
        if (i === scenes.length - 1 && dir === 1) continue
        const start = pose(i, dir * 1e-6, ratio, 0.3, -0.4).eye
        assert.ok(start.position.distanceTo(eye.position) < 1e-6)
        const near = pose(i, dir * 0.49, ratio, 0.3, -0.4).eye.position.sub(pivot)
        const side = pose(i, dir * 0.31, ratio, 0.3, -0.4).eye.position.sub(pivot)
        const pointer = pose(i, dir * 0.49, ratio, -0.83, 0.8).eye.position.sub(pivot)
        assert.ok(near.angleTo(side) > 0.19, scenes[i].id + ' should orbit')
        assert.ok(near.angleTo(pointer) > 0.132)
        assert.ok(near.length() < eye.position.distanceTo(pivot) * 0.59)
      }
    }
  assert.equal(leafTurn('08', 0), 0)
  assert.equal(leafTurn('08', -0.4), leafTurn('08', 0.4))
})
