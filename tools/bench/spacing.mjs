// Re-score the same 48 source images without rendering or decoding the movie.
// The only variable is the number of frames between the two samples.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

const dir = process.argv[2]
if (!dir) throw new Error('Provide the directory of motion PNGs from validation.mjs')
const read = (name) => readFileSync(join(dir, name))
const { rows, reference } = JSON.parse(read('motion.json'))
const { width, height, fps } = reference
const count = width * height * 3
const reports = [1, 2, 3].map((gap) => ({ gap, pairs: [] }))
const history = []
const rounded = (n) => +(n / count).toFixed(4)
const change = (a, b) => {
  let total = 0
  for (let i = 0; i < count; i++) total += Math.abs(a[i] - b[i])
  return rounded(total)
}
for (const [index, row] of rows.entries()) {
  const pixels = (name) => {
    const image = PNG.sync.read(read(name + '-' + String(index).padStart(3, '0') + '.png'))
    assert.equal(image.width, width)
    assert.equal(image.height, height)
    return image.data
  }
  const target = pixels('cycles')
  const errors = (key) => {
    const image = pixels(key)
    const rgb = new Int16Array(count)
    let n = 0,
      total = 0
    for (let i = 0; i < image.length; i += 4)
      for (let j = i; j < i + 3; j++) {
        const value = image[j] - target[j]
        rgb[n++] = value
        total += Math.abs(value)
      }
    assert.equal(rounded(total), row[key])
    return rgb
  }
  const before = errors('before'),
    after = errors('after')
  for (const { gap, pairs } of reports) {
    const prior = history[gap - 1]
    if (!prior) continue
    const pair = {
      from: index + 1 - gap,
      to: index + 1,
      original: change(before, prior.before),
      revised: change(after, prior.after),
    }
    if (gap === 1) {
      assert.equal(pair.original, row.changeBefore)
      assert.equal(pair.revised, row.changeAfter)
    }
    pairs.push(pair)
  }
  history.unshift({ before, after })
  history.length = Math.min(history.length, 3)
}
for (const r of reports) {
  r.increases = r.pairs.filter((p) => p.revised > p.original).length
  console.log(
    r.gap,
    r.increases,
    r.pairs.length,
    'largest',
    Math.max(...r.pairs.map((p) => p.revised - p.original)),
  )
}
const output = {
  fps,
  frameCount: rows.length,
  description:
    'All overlapping pairs at each spacing. Frame numbers start at 1. Mean absolute difference in signed pixel changes against Cycles, in 8-bit RGB levels. Same camera path and uncompressed pixel values as motion.json. This is a diagnostic reanalysis, not an independent sequence.',
  reports,
}
writeFileSync(join(dir, 'spacing.json'), JSON.stringify(output, null, 2) + '\n')
