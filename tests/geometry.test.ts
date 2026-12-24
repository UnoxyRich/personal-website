import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { chapters, unpack } from '../src/scene/geometry.ts'

function load(name: string) {
  const data = readFileSync(new URL('../public/koyo/' + name + '.kyo', import.meta.url))
  return unpack(new Uint8Array(gunzipSync(data)).buffer)
}

test('Every exported group contains valid indexed 3D meshes', () => {
  for (const name of chapters) {
    const { parts } = load(name)
    for (const mesh of Object.values(parts).flat()) {
      assert.ok(mesh.position.every(Number.isFinite))
      assert.ok(mesh.index.every((i) => i * 3 < mesh.position.length))
      assert.equal(mesh.index.length % 3, 0)
      assert.ok(mesh.index.length > 0)
    }
  }
  assert.equal(load('threshold').parts.andon.length, 54)
  assert.equal(load('moonrise').tables.maples.length, 4572 * 13)
  assert.equal(load('nightfall').parts.flame.length, 1)
})

test('Leaf and parasol share one continuous disk with a single open rim', () => {
  const { parts, tables } = load('maple')
  const { position, target, index } = parts.blade[0]
  assert.ok(target && target.length === position.length)
  assert.ok(target.every(Number.isFinite))
  assert.equal(tables.veins.length, 7 * 49 * 3)
  const edges = new Map<number, number>()
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; ++j) {
      const a = index[i + j],
        b = index[i + ((j + 1) % 3)]
      const id = Math.min(a, b) * 65536 + Math.max(a, b)
      edges.set(id, (edges.get(id) ?? 0) + 1)
    }
  }
  assert.equal(position.length / 3 - edges.size + index.length / 3, 1)
  for (const [id, count] of edges) {
    if (count === 2) continue
    assert.equal(count, 1)
    const i = Math.floor(id / 65536) * 3
    assert.ok(Math.hypot(target[i], target[i + 1]) > 1.62)
  }
})
