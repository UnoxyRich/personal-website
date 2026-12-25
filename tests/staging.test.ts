import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpack, type Library } from '../src/scene/geometry.ts'
import { Rail } from '../src/scene/opening.ts'
import { unpackSpace } from '../src/scene/space.ts'
import { anchors } from '../src/scene/labels.ts'
import { groupIndex } from '../src/parts.ts'
import { travel, cameras } from '../src/scene/garden-rail.ts'
import { matchProfiles } from '../src/scene/profile.ts'
import { route } from '../src/tour.ts'
import { score } from '../src/timeline.ts'

const read = (name: string) =>
  new Uint8Array(gunzipSync(readFileSync(new URL('../public/koyo/' + name + '.kyo', import.meta.url)))).buffer
const library: Library = {
  compact: false,
  lantern: unpack(read('lantern')),
  ranges: new Uint16Array(read('courtyard')),
  space: unpackSpace(read('space')),
  grove: unpackSpace(read('grove')),
  canopy: {} as HTMLImageElement,
  horizon: {} as HTMLImageElement,
  hall: {} as HTMLImageElement,
  washi: {} as HTMLImageElement,
  opening: {} as HTMLImageElement,
  radiance: {} as HTMLImageElement,
}

test('The 3D pivot tracks the photographed lantern and the title tracks the original waterline', () => {
  for (const aspect of [320 / 568, 390 / 844, 768 / 1024, 1, 4272 / 2880, 16 / 9, 21 / 9]) {
    const camera = new PerspectiveCamera(33, aspect, 0.02, 80)
    const rail = new Rail(library.lantern.view)
    const portrait = aspect <= 1.1
    rail.resize(aspect, portrait)
    const last = camera.position.clone()
    for (let i = 0; i <= 400; i++) {
      const f = score(i / 400)
      rail.place(camera, f, 0, 0, 0)
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
      if (i > 0) assert.ok(last.distanceTo(camera.position) < 0.12, 'A jump at ' + f.p)
      last.copy(camera.position)
      const point = new Vector3().project(camera)
      if (f.p === 0) {
        const uv = rail.frame
        assert.ok(Math.abs(uv.x + uv.z * (0.5 + 0.5 * point.x) - 0.68446) < 0.0001)
        assert.ok(Math.abs(uv.y + uv.w * (0.5 + 0.5 * point.y) - 0.6301) < 0.001)
        assert.ok(Math.abs(rail.title.y - (1 - 1725 / 2880)) < 1 / 2880)
        assert.ok(Math.abs((rail.title.x - uv.x) / uv.z - 0.5) < 0.0001)
      }
      if (f.p === 1) {
        assert.ok(
          Math.abs(point.x) < 0.65 && Math.abs(point.y) < 0.87,
          'The lantern must stay in frame at ' + aspect,
        )
        const from = camera.position.clone()
        rail.place(camera, f, Math.PI / 2, 0, 0)
        assert.ok(from.distanceTo(camera.position) > 0.58, 'Manual orbit must move the camera')
      }
    }
  }
})
test('One depth mesh surrounds 76 independent meshes with valid barycentric wire attributes', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { globals, lantern, courtyard, garden, leafBudget } =
      await server.ssrLoadModule('/src/scene/world.ts')
    const u = globals(library)
    const { reflectEye } = await server.ssrLoadModule('/src/scene/mirror.ts')
    const rail = new Rail(library.lantern.view)
    const eye = new PerspectiveCamera(33, 1.6, 0.02, 80)
    const reflection = new PerspectiveCamera()
    rail.resize(1.6, false)
    for (const p of [0, 0.04, 0.105, 0.21]) {
      rail.place(eye, score(p), 0, 0, 0)
      reflectEye(eye, reflection)
      assert.ok(Math.abs(eye.position.y + reflection.position.y + 0.906) < 1e-8)
      const surface = new Vector3(-0.8, -0.453, 2.6995)
      assert.ok(surface.clone().project(eye).distanceTo(surface.clone().project(reflection)) < 1e-8)
    }
    const trees = garden(library, u)
    const foliage = trees.children.filter((node: any) => node.geometry.isInstancedBufferGeometry)
    assert.equal(foliage.length, 2)
    assert.equal(
      foliage.reduce((n: number, m: any) => n + m.geometry.instanceCount, 0),
      63801,
    )
    for (const low of [false, true, false]) {
      leafBudget(trees, low)
      assert.equal(
        foliage.reduce((n: number, m: any) => n + (m.geometry.instanceCount * m.geometry.index.count) / 3, 0),
        low ? 779934 : 1559868,
      )
    }
    const backdrop = courtyard(library, u)
    assert.equal(backdrop.geometry.index.count / 3, 16384)
    assert.ok(backdrop.geometry.attributes.position.array.every(Number.isFinite))
    for (const mesh of [library.lantern, unpack(read('source')), unpack(read('control'))]) {
      const original = structuredClone(mesh)
      const group = lantern(mesh, u)
      assert.equal(group.children.length, 76)
      group.children.forEach((part: any, i: number) => {
        const { position, normal, edge } = part.geometry.attributes
        assert.equal(part.name, mesh.parts[i].name)
        assert.equal(position.count, mesh.parts[i].index.length)
        assert.ok(position.array.every(Number.isFinite))
        assert.ok(normal.array.every(Number.isFinite))
        assert.equal(edge.count, position.count)
        assert.ok(
          edge.array.every((x: number, j: number) => x === Number(j % 9 === 0 || j % 9 === 4 || j % 9 === 8)),
        )
      })
      assert.deepEqual(mesh, original)
    }
  } finally {
    await server.close()
  }
})

test('A stationary world and real perspective eye provide parallax across the opening', () => {
  const eye = new PerspectiveCamera(33, 1.6, 0.02, 80)
  const rail = new Rail(library.lantern.view)
  rail.resize(1.6, false)
  const start = new Vector3(...library.lantern.view.camera)
  const far = new Vector3(0, 0, -6)
  const near = far.clone().lerp(start, 0.67)
  const frustum = rail.frame.clone()
  let previous = new Vector3()
  let maxTravel = 0
  let peak = 0
  for (let i = 0; i <= 500; i++) {
    rail.place(eye, score(i / 500), 0, 0, 0)
    assert.equal(rail.frame.equals(frustum), true)
    if (!i) assert.ok(eye.position.distanceTo(start) < 1e-6)
    if (i) maxTravel = Math.max(maxTravel, eye.position.distanceTo(previous))
    previous.copy(eye.position)
    const { x, z, y } = eye.position
    if (z > 1.07 && z < 1.19) assert.ok(x < 0.105 && x > -1.69 && y < 0.65)
    if (z > 2.699) assert.ok(y > -0.45)
    const a = far.clone().project(eye),
      b = near.clone().project(eye)
    if (i === 0) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-7)
    if (i < 110) peak = Math.max(peak, Math.hypot(a.x - b.x, a.y - b.y))
  }
  assert.ok(peak > 0.16)
  assert.ok(maxTravel < 0.025)
  assert.ok(eye.position.distanceTo(start) > 4)
  assert.ok(Math.abs(eye.quaternion.y) > 0.16)
})

test('Grouped labels add up to every exported source and reduced triangle', () => {
  const counts = [
    [15840, 5568, 13824, 1752, 3944],
    [3456, 2616, 864, 1752, 1176],
  ]
  for (const [n, model] of [unpack(read('source')), library.lantern].entries()) {
    const sum = [0, 0, 0, 0, 0]
    for (const part of model.parts) {
      const group = groupIndex(part.name)
      assert.ok(group >= 0)
      sum[group] += part.index.length / 3
    }
    assert.deepEqual(sum, counts[n])
    for (const project of anchors(model))
      for (let i = 0; i < 360; i += 4)
        for (const side of [-1, 1]) {
          const a = project(new Vector3(), (Math.PI * i) / 180, side)
          assert.ok(a.toArray().every(Number.isFinite))
          assert.ok(Math.hypot(a.x, a.z) < 0.18)
        }
  }
})

test('Every companion view contains real solid geometry, branches and oriented foliage', () => {
  assert.deepEqual([...route].sort(), ['01', '02', '03', '04', '05', '06', '07', '08', '09'])
  for (const id of route.slice(1)) {
    const { shapes, plants, frame, subject } = unpackSpace(read('views/' + id))
    assert.ok(subject && subject.span > 0)
    assert.equal(shapes.filter((s) => s.name === subject.name).length, 1)
    assert.equal(subject.axes.length, 4)
    for (const basis of subject.axes) {
      const [x, y, z] = basis.map((axis) => new Vector3().fromArray(axis))
      assert.ok(Math.abs(x.cross(y).dot(z) - 1) < 1e-5, 'Light camera basis ' + id)
    }
    assert.equal(frame.length, 4)
    assert.ok(frame.every(Number.isFinite))
    assert.ok(shapes.length >= 5)
    assert.ok(shapes.some((s) => s.name === 'bark' || s.name === 'twig'))
    assert.ok(plants.length)
    for (const { position, index, input } of shapes) {
      assert.ok(position.every(Number.isFinite))
      assert.ok(index.every((v) => v < position.length / 3))
      assert.ok(index.length % 3 === 0 && index.length > 0)
      assert.ok(input && input >= index.length / 3)
      assert.ok(new Set(position.filter((_, i) => i % 3 === 2)).size > 1, id + ' missing surface depth')
    }
    for (const plant of plants) {
      assert.ok(plant.count > 0 && plant.scale > 0)
      assert.ok(plant.center.every(Number.isFinite))
      assert.ok(plant.axes.some((v) => v !== 0))
      assert.equal(plant.axes.length, plant.count * 6)
      assert.equal(plant.rgb.length, plant.count * 3)
    }
  }
})
test('Nightfall keeps complete foreground plants instead of isolated triangles', () => {
  const { shapes, plants } = unpackSpace(read('views/09'))
  assert.equal(plants.find((p) => p.kind === 'evergreen')?.count, 34000)
  for (const name of ['grasses', 'groundcover', 'ferns', 'glossy', 'hamamelis', 'berries']) {
    const part = shapes.find((s) => s.name === name)
    assert.ok(part && part.layer === 'object', name + ' must use the original surface lighting')
    const { index, position } = part
    const parent = Int32Array.from({ length: position.length / 3 }, (_, i) => i)
    function root(i: number) {
      while (parent[i] !== i) i = parent[i]
      return i
    }
    for (let i = 0; i < index.length; i += 3) {
      const first = root(index[i])
      parent[root(index[i + 1])] = first
      parent[root(index[i + 2])] = first
    }
    const sizes = new Map<number, number>()
    for (let i = 0; i < parent.length; i++) {
      const component = root(i)
      sizes.set(component, (sizes.get(component) ?? 0) + 1)
    }
    assert.ok(sizes.size >= 200, name + ' lost its density')
    assert.ok(Math.min(...sizes.values()) >= 8, name + ' contains a collapsed plant')
  }
})
test('The two lights share a closed set of corresponding rings with no split seam', () => {
  const { shapes } = unpackSpace(read('views/07'))
  const lamp = shapes.filter((s) => s.name === 'paper')
  assert.equal(lamp.length, 1)
  const model = matchProfiles(library.lantern, lamp[0])
  const source = model.getAttribute('position'),
    target = model.getAttribute('destination')
  assert.equal(source.count, 32 * 73)
  assert.equal(source.count, target.count)
  assert.equal(model.index?.count, 31 * 72 * 6)
  for (const v of [source, target]) {
    assert.ok(v.array.every(Number.isFinite))
    for (let j = 0; j < 32; j++) {
      const start = j * 73
      const at = (i: number) => new Vector3().fromBufferAttribute(v, start + i)
      assert.ok(at(0).distanceTo(at(72)) < 1e-5)
      if (j > 0) assert.ok(v.getY(start) > v.getY(start - 73))
      for (let i = 1; i <= 72; i++) assert.ok(at(i).distanceTo(at(i - 1)) < 0.14)
    }
  }
  model.dispose()
})
test('The crest and the andon register in both live cameras for portrait and landscape', () => {
  for (const [a, b] of [
    ['07', '05'],
    ['06', '01'],
  ]) {
    for (const aspect of [0.455, 1, 1.65, 2.13]) {
      const marks = [a, b].map((id, i) => {
        const camera = new PerspectiveCamera()
        const { frame } = unpackSpace(read('views/' + id))
        const [x, y, d] = i ? cameras[id].in : cameras[id].out
        const [l, r, b, t] = frame
        const v = new Vector3((l + x * (r - l)) * d, (t - y * (t - b)) * d, -d)
        travel(camera, id, frame, { phase: i ? -0.5 : 0.5, x: 0.5, y: 0.3, time: 3, aspect })
        return v.project(camera)
      })
      assert.ok(Math.hypot(marks[0].x - marks[1].x, marks[0].y - marks[1].y) < 1e-5)
    }
  }
})
test('The maple close-up retains 44 UV-mapped varieties at both vertex budgets', () => {
  const buffer = read('views/acer')
  const length = new DataView(buffer).getUint32(0, true)
  const { shapes, totals } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  const offset = 4 + Math.ceil(length / 4) * 4
  const count = { instances: 0, after: 0, low: 0 }
  for (const s of shapes) {
    for (const [start, n] of [
      [s.full, s.size],
      [s.low, s.budget],
    ]) {
      const index = new Uint16Array(buffer, offset + start, n)
      assert.ok(index.length > 0 && n % 3 === 0)
      assert.ok(index.every((i) => i < s.n))
    }
    const placements = new Float32Array(buffer, offset + s.matrices, 12 * s.count)
    assert.ok(placements.every(Number.isFinite))
    const uv = new Uint16Array(buffer, offset + s.uv, s.n * 2)
    assert.ok(new Set(uv).size > 40)
    count.instances += s.count
    count.after += (s.count * s.size) / 3
    count.low += (s.count * s.budget) / 3
  }
  const { shapes: models } = unpackSpace(read('views/02'))
  const copper = models.find((m) => m.name === 'copper')!
  assert.equal(totals.before + copper.input!, 49711048)
  assert.equal(count.instances + 1, 2532)
  assert.equal(shapes.length, 44)
  assert.deepEqual({ ...count, before: 49650900 }, totals)
  assert.deepEqual(count, { instances: 2531, after: 1418094, low: 358141 })
})
