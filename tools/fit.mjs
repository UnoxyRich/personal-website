import { mask } from '../src/measure.ts'
import { link, plain } from './link.mjs'

// Map a unit hypercube onto four physically meaningful controls. Phase is
// a fraction of one facet. Spacing shifts samples toward the tighter bends.
function setting([r, p, a, s]) {
  const round = (v) => Number(v.toFixed(6))
  return {
    radius: round(0.97 + 0.15 * r),
    path: round(0.985 + 0.055 * p),
    phase: round(a),
    spacing: round(-0.08 + 0.26 * s),
  }
}

// Deterministic low-discrepancy samples for a reproducible export.
function radical(index, base) {
  let f = 1,
    v = 0
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base
    v += (i % base) * f
  }
  return v
}
const candidate = (i) => [2, 3, 5, 7].map((base) => radical(i, base))

// Gaussian process regression with an RBF kernel. The periodic term
// makes phase 0 and 1 identical, as they only change the vertex numbering.
function kernel(a, b) {
  return Math.exp(
    -0.5 *
      (((a[0] - b[0]) / 0.26) ** 2 +
        ((a[1] - b[1]) / 0.3) ** 2 +
        (Math.sin(Math.PI * (a[2] - b[2])) / 0.57) ** 2 +
        ((a[3] - b[3]) / 0.32) ** 2),
  )
}
function regress(rows) {
  const n = rows.length
  const mean = rows.reduce((s, r) => s + r.loss, 0) / n
  const sd = Math.sqrt(rows.reduce((s, r) => s + (r.loss - mean) ** 2, 0) / n) || 1
  // Factor the training covariance once: K + observation noise = L Lᵀ.
  const L = rows.map(() => new Float64Array(n))
  const target = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let v = kernel(rows[i].x, rows[j].x)
      for (let k = 0; k < j; k++) v -= L[i][k] * L[j][k]
      L[i][j] = i === j ? Math.sqrt(v + 0.012) : v / L[j][j]
    }
    let y = (rows[i].loss - mean) / sd
    for (let j = 0; j < i; j++) y -= L[i][j] * target[j]
    target[i] = y / L[i][i]
  }
  const v = new Float64Array(n)
  return (x, explore) => {
    let variance = 1,
      estimate = 0
    for (let i = 0; i < n; i++) {
      let entry = kernel(x, rows[i].x)
      for (let j = 0; j < i; j++) entry -= L[i][j] * v[j]
      v[i] = entry / L[i][i]
      variance -= v[i] * v[i]
      estimate += target[i] * v[i]
    }
    return estimate - explore * Math.sqrt(Math.max(0, variance))
  }
}

// Train only on the chain, at angles offset from the full-lantern test grid.
export function fit(source) {
  const links = source.filter((p) => p.name.startsWith('Forged chain'))
  if (links.length !== 18) throw Error('Expected 18 links for the pendant')
  // Only the middle 40 columns can contain links. The rasterizer rejects
  // vertices outside this crop and keeps the same 1,024 pixels per metre.
  const width = 40
  const views = []
  for (const elevation of [-15, 0, 15])
    for (let azimuth = 3.75; azimuth < 360; azimuth += 7.5) {
      const yaw = (azimuth * Math.PI) / 180,
        pitch = (elevation * Math.PI) / 180
      views.push({ yaw, pitch, target: mask(links, yaw, pitch, width) })
    }
  function loss(params) {
    const parts = links.map((p) => link(p, params))
    let errors = 0,
      peak = 0
    for (const { yaw, pitch, target } of views) {
      const m = mask(parts, yaw, pitch, width)
      let difference = 0
      for (let i = 0; i < m.length; i++) difference += m[i] ^ target[i]
      peak = Math.max(peak, difference)
      errors += difference
    }
    return (0.55 * errors) / views.length + 0.45 * peak
  }
  const rows = []
  for (let i = 1; i <= 16; i++) {
    const x = candidate(i)
    rows.push({ x, loss: loss(setting(x)) })
  }
  const pool = Array.from({ length: 4096 }, (_, i) => candidate(17 + i))
  for (let step = 0; step < 48; step++) {
    const score = regress(rows)
    // A lower confidence bound tries under-sampled shapes first, then
    // narrows the search as the evaluation budget runs out.
    const beta = 2.2 - (1.95 * step) / 47
    let best = Infinity,
      index = 0
    for (let i = 0; i < pool.length; i++) {
      const value = score(pool[i], beta)
      if (value < best) {
        best = value
        index = i
      }
    }
    const [x] = pool.splice(index, 1)
    rows.push({ x, loss: loss(setting(x)) })
  }
  const best = rows.reduce((a, b) => (a.loss < b.loss ? a : b))
  return {
    method: 'Gaussian process, lower confidence bound',
    objective: '0.55 × mean + 0.45 × maximum mismatched chain pixels',
    training: { firstAzimuth: 3.75, step: 7.5, elevations: [-15, 0, 15] },
    settings: setting(best.x),
    views: views.length,
    evaluations: rows.length,
    unadjusted: loss(plain),
    fitted: best.loss,
    candidates: rows.map(({ x, loss }) => ({ ...setting(x), loss })),
  }
}
