import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpackSpace } from '../src/scene/space.ts'
import { wideView } from '../src/scene/garden-rail.ts'
import { topology, traceAt, sweepAt } from '../src/scene/arc.ts'
import { route } from '../src/tour.ts'

const names = ['paper', 'crest', 'veranda-lamp', 'andon', 'tea', 'copper', 'gold', 'parasol']
const scenes = route.slice(1).map((id) => {
  const file = new URL('../public/koyo/views/' + id + '.kyo', import.meta.url)
  const { subject, frame } = unpackSpace(new Uint8Array(gunzipSync(readFileSync(file))).buffer)
  assert.ok(subject)
  return { subject, frame, id }
})

test('One continuous indexed surface spans the full width and height, with no folded triangles or gaps', () => {
  const g = topology(208, 84)
  const p = g.getAttribute('position'),
    indices = g.index!.array
  let area = 0
  assert.equal(indices.length, 208 * 84 * 6)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const u = (p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a))
    const v = (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))
    assert.ok(u - v > 0)
    assert.equal(new Set([p.getZ(a), p.getZ(b), p.getZ(c)]).size, 3)
    area += (u - v) / 2
  }
  assert.ok(Math.abs(area - 1) < 0.000001)
  g.dispose()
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
      assert.ok(arc > 0 && arc < 0.0015)
    }
    if (q > 0.27 && q < 0.73) assert.equal(traceAt(q), 1)
    if (q < 0.01 || q > 0.99) assert.equal(traceAt(q), 0)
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
