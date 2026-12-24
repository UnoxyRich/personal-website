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
import { score } from '../src/timeline.ts'

const read = (name: string) =>
  new Uint8Array(gunzipSync(readFileSync(new URL('../public/koyo/' + name + '.kyo', import.meta.url)))).buffer
const library: Library = {
  compact: false,
  lantern: unpack(read('lantern')),
  ranges: new Uint16Array(read('courtyard')),
  space: unpackSpace(read('space')),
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
    assert.equal(foliage.length, 3)
    assert.equal(
      foliage.reduce((n: number, m: any) => n + m.geometry.instanceCount, 0),
      64320,
    )
    for (const low of [false, true, false]) {
      leafBudget(trees, low)
      assert.equal(
        foliage.reduce((n: number, m: any) => n + (m.geometry.instanceCount * m.geometry.index.count) / 3, 0),
        low ? 785124 : 1570248,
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

test('Eight companion cameras have foreground triangles and a separate depth field', () => {
  for (const id of ['01', '02', '04', '05', '06', '07', '08', '09']) {
    const bytes = read('views/' + id)
    const { shapes } = unpackSpace(bytes)
    const len = new DataView(bytes).getUint32(0, true)
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, len)))
    const ranges = new Uint16Array(bytes, 4 + Math.ceil(len / 4) * 4, header.cols * header.rows)
    assert.ok(new Set(ranges).size > 100)
    assert.ok(shapes.length >= 3)
    for (const { position, index } of shapes) {
      assert.ok(position.every(Number.isFinite))
      assert.ok(index.every((v) => v < position.length / 3))
      assert.ok(index.length % 3 === 0 && index.length > 0)
      assert.ok(new Set(position.filter((_, i) => i % 3 === 2)).size > 3)
    }
  }
})
