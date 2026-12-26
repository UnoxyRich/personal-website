import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { rects, images } from './images.mjs'
import { readTrace, sweepTiming, returnTiming } from './timing.mjs'
import { centers } from './panels.mjs'

const root = process.argv[2] || 'public/data/wind'
const file = join(root, 'report.json')
const checking = process.argv.includes('--check')
const recorded = checking ? JSON.parse(readFileSync(file, 'utf8')) : null
const hardware = recorded?.hardware ?? process.env.REPLAY_CHIP ?? 'Unspecified Apple Silicon'
const traces = ['sweep-1', 'sweep-2'].map((file) => readTrace(root, file))
assert.deepEqual(traces[0].geometry, traces[1].geometry)
const sweep = traces.map(sweepTiming)
const pictures = images(root)
const second = returnTiming(readTrace(root, 'return'), pictures.return.summary)
const report = {
  version: 1,
  unit: 'Metal command-buffer GPU duration in ms. Raw traces are in ns.',
  imageUnit: '8-bit RGB. Rows store sums of absolute errors. The return path uses a fixed mask.',
  captures: 'Columns are listed in panels. Each image is a lossless horizontal strip.',
  hardware,
  engine: 'Unity 6000.5.0f1',
  api: 'Metal',
  rects,
  centers,
  samples: sweep[0].samples + sweep[1].samples + second.samples,
  sweep,
  return: second,
  images: pictures,
}
if (checking) assert.deepEqual(report, recorded)
else writeFileSync(file, JSON.stringify(report) + '\n')
console.log(
  report.samples,
  'timings,',
  pictures.sweep.frames * 4 + pictures.return.frames * 5,
  'captures,',
  second.passes,
  'combined passes',
)
