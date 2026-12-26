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

for (const [filename, count] of [['validation', 6], ['validation-busy', 1]] as const)
  test(filename + ' includes all timing batches in the pooled wall-time medians', () => {
    const { timing } = JSON.parse(readFileSync('public/data/' + filename + '.json', 'utf8'))
    assert.equal(timing.runs.length, count)
    assert.equal(timing.batchesPerVersion, 16 * count)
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

test('the moving comparison uses a distinct path, matched poses and signed frame changes', () => {
  const report = JSON.parse(readFileSync('public/data/motion.json', 'utf8'))
  assert.equal(report.frameCount, 48)
  assert.equal(report.rows.length, report.frameCount)
  assert.equal(report.reference.fps, 24)
  assert.equal(report.reference.width, sweep.width)
  assert.equal(report.reference.height, sweep.height)
  assert.equal(report.browser.triangles, sweep.browser.triangles)
  const fields = ['before', 'after', 'changeBefore', 'changeAfter']
  const sums: number[] = [0, 0, 0, 0]
  for (const [index, row] of report.rows.entries()) {
    assert.equal(row.frame, index)
    const t = Math.PI * index / (report.frameCount - 1)
    assert.ok(Math.abs(row.xCm + 24 * Math.cos(t)) < 1e-5)
    assert.ok(Math.abs(row.yCm - 4 * Math.sin(2 * t)) < 1e-5)
    assert.ok(Math.abs(row.zCm + 8 * Math.sin(t)) < 1e-5)
    for (const [j, key] of fields.entries()) {
      if (!index && j > 1) {
        assert.equal(row[key], null)
        continue
      }
      assert.ok(Number.isFinite(row[key]) && row[key] > 0 && row[key] < 255)
      sums[j] += row[key]
    }
  }
  assert.deepEqual(sums.map((sum, i) => +(sum / (report.frameCount - Number(i > 1))).toFixed(5)),
    [report.error.before, report.error.after, report.change.before, report.change.after])
  assert.equal(readFileSync('public/method/camera-move.mp4').toString('ascii', 4, 8), 'ftyp')
  assert.equal(readFileSync('public/method/camera-move.jpg').readUInt16BE(), 0xffd8)
})

test('the twelve higher transition errors are also the twelve shortest steps', () => {
  const {rows} = JSON.parse(readFileSync('public/data/motion.json', 'utf8'))
  const length = (i:number) => Math.hypot(...['xCm','yCm','zCm'].map(axis=>rows[i][axis]-rows[i-1][axis]))
  const failed:number[]=[], passed:number[]=[]
  for(const r of rows.slice(1)) (r.changeAfter>r.changeBefore ? failed : passed).push(length(r.frame))
  assert.equal(failed.length,12)
  assert.ok(Math.max(...failed)<Math.min(...passed))
})

test('every overlapping pair is represented once per spacing and adjacent scores agree with the film', () => {
  const {rows}=JSON.parse(readFileSync('public/data/motion.json','utf8'))
  const {reports,frameCount}=JSON.parse(readFileSync('public/data/spacing.json','utf8'))
  assert.equal(frameCount,rows.length)
  assert.equal(reports.length,3)
  for(const [index,{gap,pairs,increases}] of reports.entries()){
    assert.equal(gap,index+1)
    assert.equal(pairs.length,frameCount-gap)
    let worse=0
    for(const [k,p] of pairs.entries()){
      assert.equal(p.from,k+1)
      assert.equal(p.to,k+gap+1)
      assert.ok(Number.isFinite(p.original)&&Number.isFinite(p.revised))
      if(p.revised>p.original)worse++
      if(gap===1){
        assert.equal(p.original,rows[p.to-1].changeBefore)
        assert.equal(p.revised,rows[p.to-1].changeAfter)
      }
    }
    assert.equal(increases,worse)
    assert.equal(worse,[12,2,0][index])
  }
})
