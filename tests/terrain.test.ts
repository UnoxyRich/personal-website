import assert from 'node:assert/strict'
import { test } from 'node:test'
import { grove } from '../src/terrain/grove.ts'
import { basin } from '../src/terrain/basin.ts'
import { mapleView, treePose } from '../src/terrain/views.ts'
import type { Model } from '../src/terrain/mesh.ts'
function checkModel(model: Model) {
  const data = model.vertices
  assert.equal(data.length, model.triangles * 18)
  assert.ok(data.every(Number.isFinite))
  return model.triangles
}
test('mesh counts refer to complete triangles at each resolution', () => {
  let prior = 0
  for (const level of [0, 1, 2]) {
    const complete = grove(level)
    const total = checkModel(complete)
    assert.ok(total > prior)
    prior = total
    const branch = grove(level, 'structure')
    assert.equal(checkModel(branch) + checkModel(grove(level, 'leaves')), total)
    assert.deepEqual(complete.vertices.subarray(0, branch.vertices.length), branch.vertices)
  }
})
test('the panorama contains a full, repeatable terrain mesh', () => {
  const model = basin()
  assert.equal(checkModel(model), 332752)
  assert.deepEqual(model.vertices, basin().vertices)
})
test('the initial maple camera fits narrow, square and wide views', () => {
  const model = grove()
  for (const aspect of [0.9, 1, 1.23, 1.68]) {
    const { distance, focus, fov } = mapleView(aspect)
    const { yaw, tilt } = treePose
    const lens = Math.tan((fov * Math.PI) / 360)
    let largest = 0
    const a = model.vertices
    for (let i = 0; i < a.length; i += 6) {
      const x = a[i] - focus[0],
        y = a[i + 1] - focus[1],
        z = a[i + 2] - focus[2]
      const u = Math.cos(yaw) * x - Math.sin(yaw) * z
      const v = Math.sin(yaw) * x + Math.cos(yaw) * z
      const h = Math.cos(tilt) * y - Math.sin(tilt) * v
      const d = distance - Math.sin(tilt) * y - Math.cos(tilt) * v
      largest = Math.max(largest, Math.abs(u) / (lens * d * aspect), Math.abs(h) / (lens * d))
    }
    assert.ok(largest < 0.98, 'mesh bound ' + largest + ' at ' + aspect)
  }
})
