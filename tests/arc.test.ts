import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpackSpace } from '../src/scene/space.ts'
import { wideView } from '../src/scene/garden-rail.ts'
import { unpack } from '../src/scene/geometry.ts'
import { pairMeshes } from '../src/scene/morph/pair.ts'
import { openingGarden, neutralCamera } from '../src/scene/morph/garden.ts'
import { bodyAt, traceAt, sweepAt, fieldOfView, spanOf } from '../src/scene/arc.ts'
import { route } from '../src/tour.ts'

const names = ['paper', 'crest', 'veranda-lamp', 'andon', 'tea', 'copper', 'gold', 'parasol']
const read = (id: string) =>
  new Uint8Array(gunzipSync(readFileSync(new URL('../public/koyo/' + id + '.kyo', import.meta.url)))).buffer
const scenes = route.slice(1).map((id) => {
  const { subject, frame, shapes, plants } = unpackSpace(read('views/' + id))
  assert.ok(subject)
  return { subject, frame, id, solids: shapes, leaves: plants }
})
const lantern = unpack(read('lantern'))
const opening = openingGarden({
  lantern,
  space: unpackSpace(read('space')),
  grove: unpackSpace(read('grove')),
})
const gardens = [opening, ...scenes, opening]

function mesh(step: number, aspect: number) {
  const frame = (index: number) => neutralCamera(lantern.view, aspect, scenes[index - 1])
  return pairMeshes({
    a: gardens[step],
    b: gardens[step + 1],
    start: frame(step),
    end: frame(step + 1),
    aspect,
    turn: spanOf(step, aspect),
    arc: fieldOfView(aspect),
  })
}

test('Each turn pairs Blender faces and leaf instances at both ends, including the portrait crop', () => {
  for (const aspect of [1.6, 390 / 844])
    for (let i = 0; i < route.length; i++) {
      const { faces, branches, matched, sprouts } = mesh(i, aspect)
      assert.ok(matched > 0 && sprouts > 0, 'Missing pair ' + i + ' at ' + aspect)
      for (const data of [faces, branches]) {
        assert.equal(data.length % 20, 0)
        assert.ok(data.length > 20000)
        for (let k = 0; k < data.length; k++)
          if (!Number.isFinite(data[k])) assert.fail('Invalid position ' + k + ' at ' + i)
        for (let j = 0; j < data.length; j += 20) {
          if (data[j + 9] < 0 || data[j + 19] < 0) assert.fail('Unpaired geometry at ' + j)
        }
      }
      // Every growing leaf has a real partner, and only one end of a
      // sprout may be collapsed. No duplicate full-sized fan at rest.
      assert.equal(sprouts * 20, branches.length)
      const planted = (offset: number) => {
        for (let k = offset + 3; k < offset + 9; k++) if (branches[k] !== 0) return true
        return false
      }
      let initial = 0,
        final = 0
      for (let j = 0; j < branches.length; j += 20) {
        const left = planted(j),
          right = planted(j + 10)
        if (!left && !right) assert.fail('Missing blade')
        initial += Number(left)
        final += Number(right)
      }
      for (const [index, total] of [
        [i, initial],
        [i + 1, final],
      ]) {
        const plants = gardens[index].leaves.reduce((sum, grove) => sum + grove.count, 0)
        assert.ok(total > 0 && total <= plants)
      }
      let trunks = 0
      for (let j = 0; j < faces.length; j += 20)
        if (faces[j + 9] === 3) {
          if (faces[j + 19] !== 3) assert.fail('Disconnected bough')
          trunks++
        }
      assert.ok(trunks > 0 && trunks % (56 * 20 * 2) === 0)
      {
        // Each pair has one continuous prop surface. Every corner belongs to
        // both models, including when they start on opposite sides of the room.
        let count = 0,
          last = 0
        for (let j = 0; j < faces.length; j += 20)
          if (faces[j + 9] === 2 || faces[j + 19] === 2) {
            assert.equal(faces[j + 9], 2)
            assert.equal(faces[j + 19], 2)
            if (i === 0) assert.ok(Math.abs(faces[j]) < 0.17 && faces[j + 10] < -1.2)
            if (count % 2 === 1)
              for (const d of [0, 1, 2, 10, 11, 12]) {
                assert.equal(faces[last + d + 6], faces[j + d])
                assert.equal(faces[last + d + 3], faces[j + d + 3])
              }
            last = j
            count++
          }
        assert.equal(count, i === 0 || i === 8 ? 101 * 128 : 80 * 128)
      }
      if (i < 2) {
        let rails = 0,
          doors = 0
        for (let j = 0; j < faces.length; j += 20) {
          if (faces[j + 9] === 7) {
            doors++
            assert.equal(faces[j + 19], 7)
            assert.ok(Math.abs(faces[j + 10]) > 2.4)
          }
          if (faces[j + 9] === (i === 0 ? 6 : 8)) {
            rails++
            assert.equal(faces[j + 19], faces[j + 9])
            if (i === 0) assert.ok(Math.abs(faces[j + 1] + 0.453) < 1e-6)
            else assert.ok(faces[j + 12] < -11.4 && faces[j + 2] > -10.2)
          }
        }
        assert.ok(rails > 1200)
        if (i === 0) assert.ok(doors > 1000)
      }
    }
})

test('Both directions turn continuously with the same full-screen grayscale phase', () => {
  assert.equal(sweepAt(0), 0)
  assert.equal(sweepAt(1), 1)
  for (let i = 0; i <= 1000; i++) {
    const q = i / 1000
    assert.ok(Math.abs(traceAt(q) - traceAt(1 - q)) < 1e-10)
    assert.ok(Math.abs(sweepAt(q) + sweepAt(1 - q) - 1) < 1e-10)
    if (i > 0) {
      const arc = sweepAt(q) - sweepAt(q - 0.001)
      assert.ok(arc > 0 && arc < 0.00158)
    }
    if (bodyAt(q) > 0 && bodyAt(q) < 1) assert.equal(traceAt(q), 1)
    if (q === 0 || q === 1) assert.equal(traceAt(q), 0)
  }
})

test('Wide cameras retain the same lens and distance under side-to-side movement', () => {
  assert.deepEqual(
    scenes.map((s) => s.subject.name),
    names,
  )
  for (const { id, frame } of scenes) {
    for (const aspect of [0.36, 0.455, 0.75, 1, 1.65, 2.13, 2.5]) {
      const camera = new PerspectiveCamera()
      const base = wideView(camera, id, frame, { aspect, x: 0, y: 0, time: 0 })
      const start = camera.position.clone()
      const lens = camera.projectionMatrix.clone()
      const at = new Vector3(0, 0, -base).project(camera)
      for (const x of [-1.7, -0.5, 0.6, 1.7]) {
        const distance = wideView(camera, id, frame, { aspect, x, y: -0.8 * x, time: 4 })
        assert.ok(camera.projectionMatrix.equals(lens))
        assert.equal(distance, base)
        const p = new Vector3(0, 0, -base).project(camera)
        assert.ok(p.distanceTo(at) > 0.0001)
        assert.ok(camera.position.distanceTo(start) > 0.0001)
      }
    }
  }
})
