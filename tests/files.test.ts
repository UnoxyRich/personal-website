import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { fromHalf, layerShader, readNetwork } from '../src/engine/network.ts'

const facts = JSON.parse(readFileSync('public/data/results.json', 'utf8'))
const header = (file: string) => {
  const data = gunzipSync(readFileSync(file))
  return JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)).toString())
}

test('the scene file holds the triangles the pages quote', () => {
  const set = header('public/scene/set.bin')
  const parts: Record<string, number> = {}
  for (const layer of set.solids) parts[layer.name] = layer.seen.count / 3
  for (const leaf of set.leaves) parts[leaf.name] = leaf.seen * leaf.levels[2].length
  parts.twigs = set.twigs.seen * 2
  parts.lantern = header('public/scene/lantern.bin').after
  assert.deepEqual(parts, facts.rebuild.parts)
  assert.equal(Object.values(parts).reduce((a, b) => a + b), facts.rebuild.drawnFromSeat)
})

test('the network file matches the trained one', () => {
  const { sizes, data, weights } = JSON.parse(readFileSync('public/scene/pixels.json', 'utf8'))
  const { layers } = readNetwork(sizes, data)
  assert.equal(layers.reduce((n, l) => n + l.weight.length + l.bias.length, 0), facts.pixels.weights)
  assert.equal(weights, facts.pixels.weights)
  assert.ok(layers.every((l) => [...l.weight, ...l.bias].every(Number.isFinite)))
  assert.equal(layerShader(layers[0], false).match(/texelFetch/g)!.length, 9)
  assert.equal(layerShader(layers[4], true).match(/texelFetch/g)!.length, 36)
})

test('half floats are read correctly', () => {
  for (const [bits, value] of [[0x3c00, 1], [0xc000, -2], [0x3555, 0.333251953125], [0x0001, 2 ** -24], [0x0000, 0]]) assert.equal(fromHalf(bits), value)
})
