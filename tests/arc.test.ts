import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpackSpace } from '../src/scene/space.ts'
import { wideView } from '../src/scene/garden-rail.ts'
import { unpack } from '../src/scene/geometry.ts'
import { limbFaces } from '../src/scene/morph/trunks.ts'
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
  const start = frame(step),
    end = frame(step + 1)
  const result = pairMeshes({
    a: gardens[step],
    b: gardens[step + 1],
    start,
    end,
    aspect,
    turn: spanOf(step, aspect),
    arc: fieldOfView(aspect),
  })
  return { ...result, cameras: [start.clip, end.clip] }
}

// Identity includes both 3D endpoints. Neighbours that merely touch in
// a still frame and separate during rotation cannot satisfy this check.
function topology(
  step: number,
  faces: Float32Array,
  leaves: Float32Array,
  links: Float32Array,
  cameras: number[][],
) {
  const bytes = Buffer.alloc(24)
  const coords = new Float32Array(bytes.buffer, bytes.byteOffset, 6)
  const point = (data: Float32Array, k: number, step = 10, round = false) => {
    for (let i = 0; i < 6; i++) {
      const x = data[k + (i % 3) + (i >= 3 ? step : 0)]
      coords[i] = round ? Math.round(x * 1e5) : x
    }
    return bytes.toString('latin1')
  }
  const graph = new Map<string, number>()
  const roots: number[] = [0]
  const vertex = (key: string) => {
    const existing = graph.get(key)
    if (existing !== undefined) return existing
    const id = roots.length
    roots.push(id)
    graph.set(key, id)
    return id
  }
  const root = (id: number) => {
    while (roots[id] !== id) {
      roots[id] = roots[roots[id]]
      id = roots[id]
    }
    return id
  }
  function join(i: number, j: number) {
    const a = root(i),
      b = root(j)
    roots[Math.max(a, b)] = Math.min(a, b)
  }
  const edges = new Map<number, number>()
  const trim: number[] = []
  const table: number[] = []
  let foot = -1
  const edge = (a: number, b: number) => {
    const key = Math.min(a, b) * 2 ** 24 + Math.max(a, b)
    edges.set(key, (edges.get(key) ?? 0) + 1)
    trim.push(key)
  }
  const cross = [0, 1, 2, 10, 11, 12]
  let limb = 0
  let solid = 0,
    panels = 0
  for (let k = 0; k < faces.length; k += 20) {
    const tag = Math.floor(faces[k + 9])
    if (faces[k + 9] !== faces[k + 19] || tag < 1 || tag === 5 || tag > 9)
      assert.fail('Unpaired or scattered triangle')
    if (tag === 2 && foot === -1) foot = vertex(point(faces, k))
    if (tag === 6 || tag === 7 || tag === 8) {
      // The millwork clips original bevels at the same beam planes. Allow
      // the precision of the 16-bit input along independently clipped edges.
      const a = vertex(point(faces, k, 10, true)),
        b = vertex(point(faces, k + 3, 10, true)),
        c = vertex(point(faces, k + 6, 10, true))
      edge(a, b)
      edge(b, c)
      edge(c, a)
      continue
    }
    // Both triangles of every structural panel share the same diagonal
    // in both poses. Includes each ring of the crown and its curved twigs.
    if (tag === 4) panels++
    if (solid++ % 2)
      for (const d of cross) {
        if (faces[k - 20 + d + 6] !== faces[k + d + 3] || faces[k - 20 + d + 3] !== faces[k + d + 6])
          assert.fail('Detached panel at ' + k + ' in group ' + tag)
      }
    if (tag === 1 || tag === 3 || tag === 9) {
      const a = vertex(point(faces, k)),
        b = vertex(point(faces, k + 3)),
        c = vertex(point(faces, k + 6))
      // Only an actual root can start a new tree. Every fork in frame
      // must already share a vertex with a grounded limb in BOTH poses.
      if (tag === 3 && limb++ % limbFaces === 0 && root(a) !== 0) {
        for (let side = 0; side < 2; side++) {
          const m = cameras[side],
            offset = k + side * 10
          const x = faces[offset],
            y = faces[offset + 1],
            z = faces[offset + 2]
          const height = m[1] * x + m[5] * y + m[9] * z + m[13]
          const depth = m[3] * x + m[7] * y + m[11] * z + m[15]
          assert.ok(depth > 0 && height < -depth, 'Unsupported limb in turn ' + step)
        }
        join(0, a)
      }
      join(a, b)
      join(a, c)
      if (tag === 1) table.push(a)
    }
  }
  assert.ok(panels > 0 && panels % 2 === 0 && solid % 2 === 0)
  if (step === 4 || step === 5) {
    assert.ok(table.length > 3000)
    for (const id of table) if (root(id) !== root(foot)) assert.fail('Saucer or leg separated from tabletop')
    if (step === 5) assert.equal(root(foot), 0, 'Tabletop must meet the same trunk in both poses')
  } else assert.equal(table.length, 0)
  for (let j = 0; j < trim.length; j += 3) {
    if (edges.get(trim[j]) === 1 && edges.get(trim[j + 1]) === 1 && edges.get(trim[j + 2]) === 1)
      assert.fail('Detached timber triangle at ' + j)
  }
  // The prism for each short stem and the actual swept geometry for
  // each long one must give every blade a path to the bark.
  assert.equal(links.length, (leaves.length / 20) * 8)
  for (let i = 0; i < links.length; i += 8) {
    const r = links[i + 3],
      s = links[i + 7]
    if (!(r * s > 0)) assert.fail('Inconsistent stem type at ' + i)
    const bud = vertex(point(leaves, (i / 8) * 20))
    const parent = vertex(point(links, i, 4))
    if (r > 0) join(bud, parent)
    else if (root(bud) !== root(parent)) assert.fail('Curved branch detached from a joint')
  }
  for (let i = 0; i < leaves.length; i += 20)
    if (root(vertex(point(leaves, i))) !== 0) assert.fail('Unrooted leaf at ' + i)
}

test('Every turn keeps connected panels, branches and leaves on desktop and portrait', () => {
  for (const aspect of [1.6, 390 / 844])
    for (let i = 0; i < route.length; i++) {
      const { faces, branches, links, center, cameras } = mesh(i, aspect)
      assert.equal(center.length, 6)
      assert.ok(center.every(Number.isFinite))
      topology(i, faces, branches, links, cameras)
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
      assert.ok(trunks > 0 && trunks % limbFaces === 0)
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
                assert.equal(faces[last + d + 6], faces[j + d + 3])
                assert.equal(faces[last + d + 3], faces[j + d + 6])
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
      assert.ok(arc > 0 && arc < 0.00122)
      if (q > 0.14 && q <= 0.86) assert.ok(arc > 0.0011, 'Uneven response across the middle of the turn')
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
