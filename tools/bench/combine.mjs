// Keep every timing, including slower runs, and pool equal-sized batches.
// node tools/bench/combine.mjs public/data/validation.json <run1.json> <run2.json> ...
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

const [dest, ...paths] = process.argv.slice(2)
const reports = paths.map(path => JSON.parse(readFileSync(path)))
assert.ok(reports.length)
const { reference, browser, description, error, time } = reports[0]
for (const report of reports) {
  assert.deepEqual(report.reference, reference)
  assert.deepEqual(report.browser, browser)
  assert.deepEqual(report.error, error)
  assert.equal(report.time.framesPerBatch, time.framesPerBatch)
  assert.equal(report.time.batches.before.length, report.time.batches.after.length)
}
const runs = reports.map(report => report.time.batches)
const median = key => {
  const values = runs.flatMap(r => r[key]).sort((a, b) => a - b)
  const middle = values.length / 2
  return (values[Math.floor(middle)] + values[Math.ceil(middle) - 1]) / 2
}
const before = median('before'), after = median('after')
const result = {
  reference, browser, description, error,
  timing: {
    description: time.description + ' Median pooled over all batches across runs.',
    framesPerBatch: time.framesPerBatch, runs,
    batchesPerVersion: runs.reduce((n, run) => n + run.before.length, 0),
    medianBefore: +before.toFixed(5), medianAfter: +after.toFixed(5),
    reductionPercent: +((1 - after / before) * 100).toFixed(4),
  },
}
writeFileSync(dest, JSON.stringify(result, null, 2) + '\n')
const change = value => (value < 0 ? 'rose by ' : 'fell by ') + Math.abs(value) + '%'
console.log('Mean RGB error %s. Median ms/draw %s.', change(error.reductionPercent), change(result.timing.reductionPercent))
