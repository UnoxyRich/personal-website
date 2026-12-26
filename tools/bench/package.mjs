// Save an already scored sweep in the site's public directory. No network
// access. Requires avifenc from libavif on PATH.
//   node tools/bench/package.mjs <run directory> public
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const [run, dest] = process.argv.slice(2)
const data = JSON.parse(readFileSync(join(run, 'sweep.json')))
const folder = join(dest, 'method', 'camera')
mkdirSync(folder, { recursive: true })
mkdirSync(join(dest, 'data'), { recursive: true })
assert.deepEqual(data.rows.map(row => row.xCm), [-40, -20, -10, -5, 0, 5, 10, 20, 40])
for (const { xCm } of data.rows) {
  for (const type of ['web', 'cycles']) {
    const key = xCm < 0 ? String(xCm) : '+' + xCm
    execFileSync('avifenc', ['--jobs', '4', '--speed', '6', '--yuv', '444', '--qcolor', '80',
      join(run, type + '-' + key + '.png'), join(folder, type + '-' + xCm + '.avif')])
  }
}
const ten = data.rows.filter(row => Math.abs(row.xCm) === 10)
const average = (ten[0].web.mae + ten[1].web.mae) / 2
const centre = data.rows.find(row => row.xCm === 0).web.mae
data.summary = { centre, meanAtTen: +average.toFixed(5), increasePercent: +((average / centre - 1) * 100).toFixed(2) }
writeFileSync(join(dest, 'data', 'sweep.json'), JSON.stringify(data, null, 2) + '\n')
