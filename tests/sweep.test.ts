import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

type Row = { xCm: number; web: { mae: number; psnr: number }; flat: { mae: number; psnr: number | null } }
const sweep = JSON.parse(readFileSync('public/data/sweep.json', 'utf8'))
const facts = JSON.parse(readFileSync('public/data/results.json', 'utf8'))
const rows: Row[] = sweep.rows

test('the camera test has both rendered views at every lateral offset', () => {
  assert.deepEqual(rows.map(row => row.xCm), [-40, -20, -10, -5, 0, 5, 10, 20, 40])
  assert.equal(sweep.width * facts.render.height, sweep.height * facts.render.width)
  assert.equal(sweep.browser.triangles, facts.rebuild.drawnFromSeat)
  for (const { xCm, web, flat } of rows) {
    for (const type of ['cycles', 'web', 'gap']) {
      const bytes = readFileSync(`public/method/camera/${type}-${xCm}.avif`)
      assert.equal(bytes.toString('ascii', 4, 12), 'ftypavif')
      const size = bytes.indexOf('ispe')
      assert.ok(size > 0)
      assert.equal(bytes.readUInt32BE(size + 8), sweep.width)
      assert.equal(bytes.readUInt32BE(size + 12), sweep.height)
    }
    assert.ok(web.mae > 0 && Number.isFinite(web.psnr))
    if (xCm === 0) assert.deepEqual(flat, { mae: 0, psnr: null })
    else assert.ok(flat.mae > 0 && Number.isFinite(flat.psnr))
  }
})

test('the ten-centimetre result averages left and right against the same centre', () => {
  const score = (x: number) => rows.find(row => row.xCm === x)!.web.mae
  const mean = (score(-10) + score(10)) / 2
  assert.equal(sweep.summary.centre, score(0))
  assert.equal(sweep.summary.meanAtTen, +mean.toFixed(5))
  assert.equal(sweep.summary.increasePercent, +((mean / score(0) - 1) * 100).toFixed(2))
  assert.ok(sweep.repeat.mae > 0)
})

test('the validation cameras differ from the development positions and preserve both scores', () => {
  const data = JSON.parse(readFileSync('public/data/validation.json', 'utf8'))
  const points: { xCm: number; yCm: number; zCm: number; before: number; after: number }[] = data.error.rows
  assert.equal(points.length, 8)
  assert.equal(new Set(points.map(row => [row.xCm, row.yCm, row.zCm].join())).size, 8)
  assert.ok(points.every(row => row.yCm !== 0 && row.zCm !== 0 && row.before > 0 && row.after > 0))
  for (const side of ['before', 'after'] as const) {
    const mean = points.reduce((total, point) => total + point[side], 0) / points.length
    const reported = side === 'before' ? data.error.meanBefore : data.error.meanAfter
    assert.equal(+mean.toFixed(5), reported)
  }
  assert.equal(+((1 - data.error.meanAfter / data.error.meanBefore) * 100).toFixed(2), data.error.reductionPercent)
  assert.equal(data.browser.triangles, sweep.browser.triangles)
  assert.equal(data.reference.width, sweep.width)
  assert.equal(data.reference.height, sweep.height)
})

test('all timing batches contribute to the pooled wall-time medians', () => {
  const { timing } = JSON.parse(readFileSync('public/data/validation.json', 'utf8'))
  for (const side of ['before', 'after'] as const) {
    const values: number[] = timing.runs.flatMap((run: Record<string, number[]>) => run[side])
    assert.equal(values.length, timing.batchesPerVersion)
    assert.ok(values.every(value => Number.isFinite(value) && value > 0))
    values.sort((a, b) => a - b)
    const middle = values.length / 2
    const reported = side === 'before' ? timing.medianBefore : timing.medianAfter
    assert.equal(+((values[middle - 1] + values[middle]) / 2).toFixed(5), reported)
  }
  assert.equal(+((1 - timing.medianAfter / timing.medianBefore) * 100).toFixed(4), timing.reductionPercent)
})
