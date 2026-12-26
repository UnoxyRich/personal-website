import type { Solid } from './pair.ts'

// Match complete horizontal rings on both lamps. The hexagonal lantern and
// the fluted paper shell have different tessellations and point counts.
// Intersect every ring with the real mesh edges, preserving the projecting
// eaves and trim before transferring those rings to shared indices.
type Profile = { origin: [number, number]; levels: number[]; solids: Solid[] }
const n = 64
const arc = (2 * Math.PI) / n
const dx = Array.from({ length: n }, (_, j) => Math.cos(j * arc))
const dz = Array.from({ length: n }, (_, j) => Math.sin(j * arc))
function survey({ origin, levels, solids }: Profile) {
  const radii = levels.map(() => new Float32Array(n))
  for (const { position: v, index } of solids) {
    for (let i = 0; i < index.length; i += 3) {
      const ia = 3 * index[i],
        ib = 3 * index[i + 1],
        ic = 3 * index[i + 2]
      const order = [ia, ib, ic].sort((a, b) => v[a + 1] - v[b + 1])
      const [a, b, c] = order
      for (let k = 0; k < levels.length; k++) {
        const h = levels[k]
        if (h < v[a + 1]) continue
        if (h >= v[c + 1]) break
        const f = (h - v[a + 1]) / (v[c + 1] - v[a + 1])
        const l = h < v[b + 1] ? a : b,
          r = l === a ? b : c
        const g = (h - v[l + 1]) / (v[r + 1] - v[l + 1])
        const x = v[a] + f * (v[c] - v[a]) - origin[0],
          z = v[a + 2] + f * (v[c + 2] - v[a + 2]) - origin[1]
        const u = v[l] + g * (v[r] - v[l]) - origin[0] - x,
          w = v[l + 2] + g * (v[r + 2] - v[l + 2]) - origin[1] - z
        const ring = radii[k]
        for (let j = 0; j < n; j++) {
          const den = dx[j] * w - dz[j] * u
          if (Math.abs(den) < 1e-11) continue
          const q = (dz[j] * x - dx[j] * z) / den
          if (q < -0.0001 || q > 1.0001) continue
          ring[j] = Math.max(ring[j], (x * w - z * u) / den)
        }
      }
    }
  }
  const points = new Float32Array(levels.length * n * 3)
  for (let k = 0; k < levels.length; k++) {
    const ring = radii[k],
      prev = radii[k - 1]
    let mean = 0,
      count = 0
    for (const value of ring)
      if (value > 0) {
        mean += value
        count++
      }
    mean = count ? mean / count : 0
    for (let j = 0; j < n; j++) {
      const r = ring[j] || mean || prev?.[j] || 0.001
      ring[j] = r
      const i = 3 * (k * n + j)
      points[i] = origin[0] + dx[j] * r
      points[i + 1] = levels[k]
      points[i + 2] = origin[1] + dz[j] * r
    }
  }
  return points
}
export function pendants(a: Solid[], b: Solid[], stone = false) {
  const levelsA: number[] = [],
    levelsB: number[] = []
  const marks = [
    [-0.206, -0.131, 5],
    [-0.154, -0.114, 10],
    [-0.118, -0.079, 7],
    [-0.107, -0.042, 29],
    [0.083, 0.571, 13],
    [0.137, 0.615, 9],
    [0.19, 0.641, 8],
    [0.234, 0.764, 21],
    [0.755, 1.48, 1],
  ]
  if (stone) {
    // Foot, plinth, fire box and mossy cap in the garden's stone light.
    const landmarks = [-1.08, -0.391, -0.155, -0.092, 0.17, 0.31, 0.525, 0.686, 0.714]
    marks.forEach((row, i) => (row[1] = landmarks[i]))
  }
  for (let i = 1; i < marks.length; i++) {
    const [x, y, steps] = marks[i - 1]
    for (let j = 0; j < steps; j++) {
      levelsA.push(x + ((marks[i][0] - x) * j) / steps)
      levelsB.push(y + ((marks[i][1] - y) * j) / steps)
    }
  }
  const first = survey({ origin: [0, 0], levels: levelsA, solids: a })
  const second = survey({ origin: stone ? [0.73, -6.68] : [-1.496, -8.72], levels: levelsB, solids: b })
  if (stone) {
    // The suspension chain starts at one point on the cap, rather than
    // extending the whole top ring up the length of the hanging lamp.
    const p = b[0].position
    let peak = 0
    for (let i = 3; i < p.length; i += 3) if (p[i + 1] > p[peak + 1]) peak = i
    for (let i = levelsA.findIndex((h) => h >= 0.233) * n * 3; i < second.length; i += 3) {
      second[i] = p[peak]
      second[i + 1] = p[peak + 1]
      second[i + 2] = p[peak + 2]
    }
    return connect(second, first)
  }
  return connect(first, second)
}

export function connect(first: Float32Array, second: Float32Array, n = 64, tag = 2) {
  const rings = first.length / (3 * n)
  const out = new Float32Array(40 * n * (rings - 1))
  let at = 0
  const append = (x: number, y: number, z: number) => {
    for (const vertices of [first, second]) {
      for (const start of [x, y, z]) for (let m = 0; m < 3; m++) out[at++] = vertices[3 * start + m]
      out[at++] = tag
    }
  }
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < n; j++) {
      const l = i * n + j,
        r = i * n + ((j + 1) % n)
      append(l, l + n, r)
      append(r + n, r, l + n)
    }
  return out
}

// Take a closed cross section through a component in its own frame.
// Matching sections makes each ring travel together, even on a phone
// where a component can be wider than the shared camera angle.
function sections(solid: Solid) {
  const { position: p, index } = solid
  let bottom = Infinity,
    top = -Infinity
  for (let i = 1; i < p.length; i += 3) {
    bottom = Math.min(bottom, p[i])
    top = Math.max(top, p[i])
  }
  const rows = 81
  const xyz = new Float32Array(3 * n * rows)
  const ribs: number[][] = Array.from({ length: rows }, () => [])
  // Most of the height of 07's paper lantern above its cap is cord.
  // Give the cord its own final span so it does not become a broad
  // column when the top of the roof crest takes its place.
  const suspended = solid.name === 'paper'
  const span = suspended ? rows - 1 : rows
  const step = ((suspended ? 0.767 : top) - bottom) / span
  for (let i = 0; i < index.length; i += 3) {
    const v = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3].sort((a, b) => p[a + 1] - p[b + 1])
    const [a, b, c] = v
    const start = Math.ceil((p[a + 1] - bottom) / step - 0.5)
    const end = Math.min(span, Math.ceil((p[c + 1] - bottom) / step - 0.5))
    for (let row = start; row < end; row++) {
      const y = bottom + (row + 0.5) * step
      const f = (y - p[a + 1]) / (p[c + 1] - p[a + 1])
      const l = y < p[b + 1] ? a : b,
        r = l === a ? b : c
      const g = (y - p[l + 1]) / (p[r + 1] - p[l + 1])
      const segment = ribs[row]
      segment.push(
        p[a] + (p[c] - p[a]) * f,
        p[a + 2] + (p[c + 2] - p[a + 2]) * f,
        p[l] + (p[r] - p[l]) * g,
        p[l + 2] + (p[r + 2] - p[l + 2]) * g,
      )
    }
  }
  for (let j = 0; j < span; j++) {
    const segments = ribs[j]
    const y = bottom + (j + 0.5) * step
    if (!segments.length) {
      if (j > 0) xyz.copyWithin(3 * j * n, 3 * (j - 1) * n, 3 * j * n)
      continue
    }
    let min = Infinity,
      max = -Infinity
    for (let i = 0; i < segments.length; i += 2) {
      min = Math.min(min, segments[i])
      max = Math.max(max, segments[i])
    }
    for (let l = 0; l < n; l++) {
      const x = min + (max - min) * (0.5 + 0.49999 * dx[l])
      const front = l < n / 2
      let nearest = Infinity,
        alternate = 0,
        z = front ? -Infinity : Infinity
      for (let k = 0; k < segments.length; k += 4) {
        const a = segments[k],
          b = segments[k + 2]
        const d = Math.abs(x - a)
        if (d < nearest) {
          nearest = d
          alternate = segments[k + 1]
        }
        if (a === b || x < Math.min(a, b) || x > Math.max(a, b)) continue
        const h = segments[k + 1] + ((segments[k + 3] - segments[k + 1]) * (x - a)) / (b - a)
        z = front ? Math.max(z, h) : Math.min(z, h)
      }
      const s = 3 * (j * n + l)
      xyz[s] = x
      xyz[s + 1] = y
      xyz[s + 2] = Number.isFinite(z) ? z : alternate
    }
  }
  if (suspended) {
    const i = 3 * n * span
    for (let j = 0; j < n; j++) {
      xyz[i + 3 * j] = -1.496 + 0.0019 * dx[j]
      xyz[i + 3 * j + 1] = top
      xyz[i + 3 * j + 2] = -8.72 + 0.0019 * dz[j]
      const neck = i + 3 * j - 3 * n
      xyz[neck] = xyz[i + 3 * j]
      xyz[neck + 2] = xyz[i + 3 * j + 2]
    }
  }
  return xyz
}

export function ornaments(a: Solid, b: Solid) {
  const start = sections(a),
    end = sections(b)
  if (a.name === 'paper') {
    // Pin the cord to the summit instead of fanning the top ring across
    // the crest. As the cord shortens it remains a narrow thread.
    const p = b.position
    let top = 0
    for (let j = 3; j < p.length; j += 3) if (p[j + 1] > p[top + 1]) top = j
    for (let k = end.length - 6 * n; k < end.length; k += 3) {
      end[k] = p[top]
      end[k + 1] = p[top + 1]
      end[k + 2] = p[top + 2]
    }
  }
  return connect(start, end)
}
