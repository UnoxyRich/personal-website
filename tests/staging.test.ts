import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { PerspectiveCamera, Vector3 } from 'three'
import { unpack, type Library } from '../src/scene/geometry.ts'
import { Rail } from '../src/scene/opening.ts'
import { score, stops } from '../src/timeline.ts'

const read = (name: string) =>
  new Uint8Array(gunzipSync(readFileSync(new URL('../public/koyo/' + name + '.kyo', import.meta.url)))).buffer
const library: Library = {
  lantern: unpack(read('lantern')),
  ranges: new Uint16Array(read('courtyard')),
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
        const uv = rail.crop
        assert.ok(Math.abs(uv.x + uv.z * (0.5 + 0.5 * point.x) - 0.68446) < 0.0001)
        assert.ok(Math.abs(uv.y + uv.w * (0.5 + 0.5 * point.y) - 0.6301) < 0.001)
        assert.ok(Math.abs(rail.title.y - (1 - 1725 / 2880)) < 0.0001)
        assert.ok(Math.abs((rail.title.x - uv.x) / uv.z - 0.5) < 0.0001)
      }
      if (stops.some((p) => p === f.p)) {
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
    const { globals, lantern, courtyard } = await server.ssrLoadModule('/src/scene/world.ts')
    const u = globals(library)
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
