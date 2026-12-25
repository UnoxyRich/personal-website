// Optional, independent GPU experiment. No editor runtimes or native
// projects participate in this test. Node and the macOS SDK are required.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { BufferAttribute, BufferGeometry } from 'three'
import { unpack } from '../../src/scene/geometry.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))
const work = mkdtempSync(join(tmpdir(), 'koyo-metal-'))
const files = {}
function prepare(name, file) {
  const archive = readFileSync(join(root, 'public/koyo', file))
  files[file] = createHash('sha256').update(archive).digest('hex')
  const { parts } = unpack(new Uint8Array(gunzipSync(archive)).buffer)
  const vertices = []
  const indices = []
  for (const { position, index, kind } of parts) {
    const shape = new BufferGeometry()
    shape.setAttribute('position', new BufferAttribute(position, 3))
    shape.setIndex(new BufferAttribute(index, 1))
    shape.computeVertexNormals()
    const normals = shape.getAttribute('normal').array
    const base = vertices.length / 8
    const material = ['bronze', 'gold', 'paper'].indexOf(kind)
    assert.ok(material >= 0)
    for (let j = 0; j < position.length; j += 3) {
      vertices.push(
        position[j],
        position[j + 1],
        position[j + 2],
        material,
        normals[j],
        normals[j + 1],
        normals[j + 2],
        0,
      )
    }
    for (const n of index) indices.push(base + n)
  }
  assert.ok(vertices.length / 8 <= 65536 && indices.every((i) => i >= 0 && i < vertices.length / 8))
  writeFileSync(join(work, name + '.vertices'), Buffer.from(Float32Array.from(vertices).buffer))
  writeFileSync(join(work, name + '.indices'), Buffer.from(Uint16Array.from(indices).buffer))
  return { vertices: vertices.length / 8, triangles: indices.length / 3 }
}
function stats(samples) {
  const sorted = samples.slice().sort((a, b) => a - b)
  const n = sorted.length
  assert.ok(sorted.every((x) => Number.isInteger(x) && x > 0))
  return {
    samples: n,
    medianNs: (sorted[n / 2 - 1] + sorted[n / 2]) / 2,
    p95Ns: sorted[Math.ceil(n * 0.95) - 1],
  }
}

try {
  assert.equal(process.platform, 'darwin', 'Metal requires macOS')
  const source = prepare('source', 'source.kyo')
  const optimized = prepare('optimized', 'lantern.kyo')
  const binary = join(work, 'render')
  execFileSync('swiftc', ['-O', join(root, 'tools/engines/metal.swift'), '-o', binary], { stdio: 'inherit' })
  const runs = Array.from({ length: 5 }, () => {
    execFileSync(binary, [work], { stdio: 'inherit' })
    return JSON.parse(readFileSync(join(work, 'timings.json'), 'utf8'))
  })
  const { gpu, coverage } = runs[0]
  for (const run of runs) {
    assert.equal(run.gpu, gpu)
    assert.deepEqual(run.coverage, coverage)
    assert.equal(run.samples.length, 432)
  }
  const samples = runs.flatMap((r) => r.samples)
  const trials = runs.map(({ samples }) => ({
    source: stats(samples.map((s) => s[0])),
    optimized: stats(samples.map((s) => s[1])),
  }))
  const a = stats(samples.map((s) => s[0])),
    b = stats(samples.map((s) => s[1]))
  const result = {
    scope:
      'Isolated offscreen Metal pass on the two Kōyō lantern meshes. This measures GPU command buffer duration on the listed device. It excludes game logic, presentation, browser rendering, shadows and editor runtimes.',
    gpu,
    width: 1920,
    height: 1080,
    instances: 64,
    files,
    pass: 'Single indexed, instanced draw. Two-sided triangles, depth test, fixed lighting, RGBA8 and 32-bit depth. The 8 × 8 array is centred on the complete lamp and chain.',
    protocol:
      'Five runs. Each run starts with two validation draws followed by 72 warm-up draws. Six laps of 72 camera angles per variant, changing which variant draws first on every angle and lap. Each lap contains 24 azimuths in 15 degree increments at elevations of -20, 0 and 20 degrees.',
    source: { ...source, ...a },
    optimized: { ...optimized, ...b },
    trials,
    coverageDescription:
      'Pixels covered by each of the 64 lamps during separate validation draws, original then optimized. GPU readback is excluded from the timings.',
    coverage,
    sampleOrder:
      'Pairs of [original, optimized] GPU times in nanoseconds. Each duration equals gpuEndTime minus gpuStartTime for the whole command buffer.',
    pairsNs: samples,
  }
  console.log(gpu, source, a, optimized, b)
  console.log(
    'Reduction in median GPU duration',
    (((a.medianNs - b.medianNs) * 100) / a.medianNs).toFixed(1) + '%',
  )
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result) + '\n')
} finally {
  rmSync(work, { recursive: true, force: true })
}
