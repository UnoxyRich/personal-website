import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { arms } from './panels.mjs'
import { targets } from './images.mjs'
const sorted = (list) => list.slice().sort((a, b) => a - b)
const median = (list) => {
  const a = sorted(list)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
const p95 = (list) => sorted(list)[Math.ceil(0.95 * list.length) - 1]
const variants = ['stillCut', 'windCut', 'stillFade', 'windFade', 'narrow', 'indexed']
const scale = 6.2 / (2 * Math.tan(Math.PI / 10))
const D = scale / 0.32,
  N = scale / (0.32 + 0.68 * 0.32)
export const distance = (i) =>
  0.96 * N + (1.12 * D - 0.96 * N) * (1 + Math.cos((2 * Math.PI * i) / 719)) * 0.5

export function readTrace(root, name) {
  const back = name === 'return'
  const lines = readFileSync(join(root, name + '.csv'), 'utf8')
    .trim()
    .split(/\r?\n/)
  assert.equal(lines.shift(), 'block,order,case,step,metres,renderers,fine,triangles,gpu_ns')
  const count = back ? 720 : 96,
    blocks = back ? 4 : 18,
    keys = back ? arms : variants
  assert.equal(lines.length, blocks * count * keys.length)
  const data = Object.fromEntries(keys.map((key) => [key, Array.from({ length: blocks }, () => [])]))
  const geometry = Object.fromEntries(keys.map((key) => [key, []]))
  for (const [i, line] of lines.entries()) {
    const [b, pos, arm, step, z, objects, fine, triangles, time] = line.split(',')
    const block = Math.floor(i / count / keys.length),
      j = Math.floor(i / count) % keys.length,
      f = i % count
    const id = back
      ? j === 4
        ? 'repeat'
        : arms[(j + block) % 4]
      : variants[([0, 1, 5, 2, 4, 3][j] + block) % 6]
    assert.deepEqual([+b, +pos, arm, +step], [block, j, id, f])
    assert.ok(Math.abs(+z - (back ? distance(f) : 14 + (22 * f) / 95)) < 0.00002, 'camera mismatch')
    assert.ok(Number.isSafeInteger(+time) && +time > 0, 'missing GPU sample')
    assert.ok(+fine >= 0 && +fine <= 3 && +objects >= 3 && +objects - Number(fine) <= 3)
    assert.equal(+triangles, (+objects - fine) * 46972 + Number(fine) * 127194)
    data[id][block].push(+time / 1e6)
    if (!block) geometry[arm].push([+objects, +fine])
    else assert.deepEqual([+objects, +fine], geometry[arm][f], name + ' LOD sample misalignment')
  }
  assert.deepEqual(geometry.indexed, geometry.windFade)
  if (back) assert.deepEqual(geometry.repeat, geometry.windFade)
  else {
    assert.deepEqual(geometry.stillFade, geometry.windFade)
    assert.deepEqual(geometry.stillCut, geometry.windCut)
  }
  return { samples: lines.length, blocks, count, data, geometry }
}
export function sweepTiming(trace) {
  const { samples, blocks, count, data, geometry } = trace
  const overlap = geometry.windFade.map(([renders]) => renders === 6)
  const range = overlap.flatMap((match, i) => (match ? [i] : []))
  const regions = {
    near: (i) => i < geometry.windFade.findIndex(([n]) => n > 3),
    overlap: (i) => overlap[i],
    far: (i) => geometry.windFade[i][1] === 0,
    all: () => true,
  }
  const stats = {}
  for (const [zone, include] of Object.entries(regions)) {
    const statsForZone = {}
    const measurements = {}
    for (const variant of variants) {
      const passes = data[variant].map((row) => row.filter((_, i) => include(i)))
      const tails = passes.map(p95)
      const medians = passes.map(median)
      measurements[variant] = medians
      statsForZone[variant] = {
        positions: passes[0].length,
        medianMs: median(medians),
        p95ms: median(tails),
        p95range: [Math.min(...tails), Math.max(...tails)],
      }
    }
    // Compare interventions within the same order-balanced block.
    const m = measurements
    const relativeTo = (control) => m.windFade.map((t, i) => t - m[control][i])
    const switchEffect = relativeTo('windCut'),
      windEffect = relativeTo('stillFade')
    statsForZone.comparison = {
      switchMs: median(switchEffect),
      windMs: median(windEffect),
      lowerOnSwitch: switchEffect.filter((n) => n > 0).length,
      lowerWithoutWind: windEffect.filter((n) => n > 0).length,
      largerSwitchEffect: switchEffect.filter((s, i) => s > windEffect[i]).length,
    }
    stats[zone] = statsForZone
  }
  const poses = geometry.windFade.map(([drawn, fine], i) => ({
    metres: 14 + (22 * i) / (count - 1),
    drawn,
    fine,
    triangles: fine * 127194 + (drawn - fine) * 46972,
    medianMs: variants.map((v) => median(data[v].map((row) => row[i]))),
  }))
  return { samples, blocks, count, variants, stats, poses, range: [range[0], range.at(-1)] }
}
export function returnTiming(trace, pictures) {
  const { data, blocks, count, samples } = trace
  const regions = {}
  const selections = {
    full: () => true,
    approach: (i) => i < 360,
    retreat: (i) => i >= 360,
    overlap: (i) => distance(i) >= N && distance(i) <= D,
  }
  for (const [label, select] of Object.entries(selections)) {
    const p95ms = {}
    const length = data.windFade[0].filter((_, i) => select(i)).length
    for (const variant of arms)
      p95ms[variant] = data[variant].map((row) => p95(row.filter((_, i) => select(i))))
    const baseline = p95ms.windFade.map((t, i) => (t + p95ms.repeat[i]) / 2)
    const noise = baseline.map((v, i) => Math.abs(p95ms.windFade[i] - p95ms.repeat[i]) / v)
    const results = {}
    for (const name of targets) {
      const gains = baseline.map((time, i) => 1 - p95ms[name][i] / time)
      results[name] = { gains, gain: median(gains), wins: gains.filter((n) => n > 0).length }
    }
    regions[label] = { length, p95ms, noise, medianNoise: median(noise), results }
  }
  const { medianNoise, results } = regions.full
  const gates = {
    speed: Math.max(0.05, 2 * medianNoise),
    wins: 3,
    still: pictures.repeat.maxStill + 1,
    motion: pictures.repeat.maxMotion + 1,
  }
  let passes = 0
  for (const arm of targets) {
    const timing = results[arm]
    timing.speedOK = timing.gain > gates.speed && timing.wins >= gates.wins
    timing.stillOK = pictures[arm].maxStill <= gates.still
    timing.motionOK = pictures[arm].maxMotion <= gates.motion
    timing.pass = timing.speedOK && timing.stillOK && timing.motionOK
    if (timing.pass) passes++
  }
  return { samples, blocks, count, regions, gates, passes }
}
