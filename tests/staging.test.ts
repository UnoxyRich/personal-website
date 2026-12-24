import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
import { chapters, unpack, type Library } from '../src/scene/geometry.ts'
import { score } from '../src/timeline.ts'

test('Building the hillside and garden never changes a shared source mesh', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { buildWorld } = await server.ssrLoadModule('/src/scene/world.ts')
    const { Surfaces, globals } = await server.ssrLoadModule('/src/scene/materials.ts')
    const library: Library = { parts: {}, tables: {}, maps: {} }
    for (const chapter of chapters) {
      const data = gunzipSync(readFileSync(new URL('../public/koyo/' + chapter + '.kyo', import.meta.url)))
      const source = unpack(new Uint8Array(data).buffer)
      Object.assign(library.parts, source.parts)
      Object.assign(library.tables, source.tables)
      Object.assign(library.maps, source.maps)
    }
    const source = Object.values(library.parts).flat()
    const baseline = source.map((piece) => piece.position.slice())
    for (const portrait of [true, false]) {
      const world = buildWorld(library, new Surfaces(globals()), portrait)
      for (const p of [0.18, 0.287, 0.446, 0.53, 0.782, 0.85, 0.948, 1, 0.625, 0.145, 0]) {
        world.update(score(p), 0, portrait, portrait ? 0.46 : 1.6)
        world.scene.updateMatrixWorld()
      }
      const form = world.scene.getObjectByName('Bamboo · Seven fans')
      for (const a of Object.values(form.geometry.attributes) as { array: Float32Array }[]) {
        assert.ok(a.array.every(Number.isFinite), 'All bamboo centerlines must be finite')
      }
      for (let i = 0; i < source.length; i++) {
        assert.ok(
          source[i].position.every((x, j) => x === baseline[i][j]),
          source[i].name + ' was modified',
        )
      }
    }
  } finally {
    await server.close()
  }
})
