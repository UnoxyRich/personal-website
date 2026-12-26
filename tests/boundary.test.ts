import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import png from 'pngjs'

type Arm = 'original' | 'fadeOnly' | 'skipGlowOnly' | 'both'
type Row = { signedCm: number; xCm: number; yCm: number; zCm: number; errors: Record<Arm, number[]> }
const data = JSON.parse(readFileSync('public/data/boundary.json', 'utf8'))
const rows: Row[] = data.rows
const arms: Arm[] = ['original', 'fadeOnly', 'skipGlowOnly', 'both']
const page = readFileSync('method.html', 'utf8')
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

test('the diagnostic covers the entire fade, both boundaries, the centre and both sides', () => {
  assert.deepEqual(data.reference.seeds, [17, 73])
  assert.deepEqual(
    rows.map((r) => r.signedCm),
    [-8.1, -6.9, -5.7, -3.6, -1.5, -0.3, 0, 0.3, 1.5, 3.6, 5.7, 6.9, 8.1],
  )
  for (const { signedCm, xCm, yCm, zCm, errors } of rows) {
    assert.ok(Math.abs(Math.hypot(xCm, yCm, zCm) - Math.abs(signedCm)) < 1e-6)
    assert.ok(
      Math.abs(xCm - (2 * signedCm) / 3) < 1e-6 && Math.abs(yCm - signedCm / 3) < 1e-6 && zCm === -xCm,
    )
    for (const arm of arms) {
      assert.equal(errors[arm].length, 2)
      assert.ok(errors[arm].every((v) => v > 0 && v < 255))
    }
  }
  for (const arm of arms) {
    const score = mean(rows.flatMap((r) => r.errors[arm]))
    assert.equal(+score.toFixed(6), data.average[arm])
    assert.ok(page.includes(score.toFixed(4)))
  }
})

test('both seeds agree about the two interventions with either setting held fixed', () => {
  for (const j of [0, 1]) {
    for (const { signedCm, errors: e } of rows) {
      const changed = Math.abs(signedCm) > 0.3
      assert.equal(Math.sign(e.original[j] - e.fadeOnly[j]), Number(changed))
      assert.equal(Math.sign(e.skipGlowOnly[j] - e.both[j]), Number(changed))
      assert.ok(e.original[j] > e.skipGlowOnly[j] && e.fadeOnly[j] > e.both[j])
    }
  }
  const gain = (row: Row) => mean(row.errors.skipGlowOnly) - mean(row.errors.both)
  const [left, right] = [gain(rows[0]), gain(rows.at(-1)!)]
  assert.ok(right / left > 1.9 && right / left < 2)
  for (const v of [left, right]) assert.ok(page.includes(v.toFixed(4)))
})

test('the local gain and regression survive a new seed and match the displayed lossless pixels', () => {
  const { size, selectedWith, signedCm, boxes } = data.regions
  assert.equal(signedCm, 8.1)
  assert.equal(selectedWith, data.reference.seeds[0])
  assert.equal(boxes.length, 2)
  for (const [k, box] of boxes.entries()) {
    const image = png.PNG.sync.read(readFileSync('public/method/' + box.file))
    assert.equal(image.width, 3 * size)
    assert.equal(image.height, size)
    for (const [column, arm] of ['skipGlowOnly', 'both'].entries()) {
      let sum = 0
      for (let row = 0; row < size; row++)
        for (let x = 0; x < size; x++)
          for (let channel = 0; channel < 3; channel++) {
            const i = (row * image.width + x) * 4 + channel
            sum += Math.abs(image.data[i] - image.data[i + 4 * (column + 1) * size])
          }
      const mae = sum / (3 * size * size)
      assert.equal(+mae.toFixed(6), box[arm][0])
      assert.ok(page.includes(mae.toFixed(2)))
    }
    for (const seed of [0, 1])
      assert.equal(Math.sign(box.skipGlowOnly[seed] - box.both[seed]), k === 0 ? 1 : -1)
  }
})
