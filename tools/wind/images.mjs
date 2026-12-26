import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { paths, height, frameName } from './panels.mjs'

// Half-open screen bounds, fixed before the second replay. See framing.cpp.
// Pixels within the intersection of two rectangles count only once.
export const rects = [
  [45, 120, 564, 498],
  [425, 123, 840, 479],
  [697, 123, 1216, 490],
]
export const targets = ['windCut', 'narrow', 'indexed']
const best = (rows, field) => rows.reduce((a, b) => (b[field] > a[field] ? b : a))

function scores(root, path) {
  const { labels, width, frames } = paths[path]
  const returning = path === 'return'
  const included = new Uint8Array(width * height)
  if (returning) {
    for (const [l, t, r, b] of rects)
      for (let y = t; y < b; y++) included.fill(1, y * width + l, y * width + r)
  } else included.fill(1)
  const pixels = included.reduce((a, b) => a + b, 0)
  let last = null
  let prior = -10
  const results = []
  for (const frame of frames) {
    const image = PNG.sync.read(readFileSync(join(root, path, frameName(frame))))
    assert.deepEqual([image.width, image.height], [labels.length * width, height])
    const data = image.data
    const row = { frame }
    const next = returning ? frame === prior + 1 : frame > 2
    if (!returning) row.metres = frame === 0 ? 14 : frame === 1 ? 36 : (248 + frame) / 10
    for (let j = 1; j < labels.length; j++) {
      let different = 0,
        changed = 0,
        abs = 0,
        temporal = 0,
        step = 0
      for (let y = 0; y < height; y++) {
        let a = y * image.width * 4
        for (let x = 0; x < width; x++, a += 4) {
          const b = a + j * width * 4
          const r = Math.abs(data[b] - data[a]),
            g = Math.abs(data[b + 1] - data[a + 1]),
            blue = Math.abs(data[b + 2] - data[a + 2])
          const max = Math.max(r, g, blue)
          if (max) different++
          if (!included[y * width + x]) continue
          if (max >= 16) changed++
          abs += r + g + blue
          if (next)
            for (let c = 0; c < 3; c++) {
              const change = data[b + c] - last[b + c]
              step += Math.abs(change)
              temporal += Math.abs(change - (data[a + c] - last[a + c]))
            }
        }
      }
      row[labels[j]] = { different, changed, abs, temporal: next ? temporal : null, step: next ? step : null }
    }
    results.push(row)
    last = data
    prior = frame
  }
  const summary = {}
  for (const name of labels.slice(1)) {
    const rows = results.map((row) => ({ frame: row.frame, ...row[name] }))
    const still = best(rows, 'abs'),
      motion = best(
        rows.filter((r) => r.temporal !== null),
        'temporal',
      )
    const analysis = {
      maxStill: still.abs / (pixels * 3),
      stillFrame: still.frame,
      maxMotion: motion.temporal / (pixels * 3),
      motionFrame: motion.frame,
      identical: rows.filter((r) => r.different === 0).length,
    }
    if (!returning) {
      const middle = rows.slice(2)
      const worst = best(middle, 'changed')
      Object.assign(analysis, {
        endpointMatches: rows.slice(0, 2).filter((r) => !r.different).length,
        failures: middle.filter((r) => r.changed * 100 > pixels).length,
        largestChange: worst.changed,
        peakFrame: worst.frame,
        worstStep: best(middle, 'step').step / (pixels * 3),
      })
    }
    summary[name] = analysis
  }
  return { width, height, pixels, frames: frames.length, panels: labels, summary, rows: results }
}
export function images(root) {
  return { sweep: scores(root, 'sweep'), return: scores(root, 'return') }
}
