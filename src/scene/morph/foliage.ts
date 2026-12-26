import { distribute, select } from './balance.ts'
import type { Garden, Pair, Pose } from './pair.ts'

type Field = {
  id: Uint32Array
  // Angular bearing in the shared world, elevation, and logarithmic range.
  x: Float32Array
  y: Float32Array
  z: Float32Array
  data: Float32Array
  count: number
}
const stride = 10
function field(size: number): Field {
  return {
    id: new Uint32Array(size),
    x: new Float32Array(size),
    y: new Float32Array(size),
    z: new Float32Array(size),
    data: new Float32Array(size * stride),
    count: 0,
  }
}
function project(garden: Garden, camera: Pose, pair: Pair, right: boolean) {
  const m = camera.clip,
    span = Math.tan(0.5 * pair.arc)
  const store = field(garden.leaves.reduce((n, v) => n + v.count, 0))
  const mark = (x: number, y: number, z: number) => {
    const d = m[3] * x + m[7] * y + m[11] * z + m[15]
    if (d < 0.035) return false
    const px = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
    const py = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
    if (Math.abs(px) > 2.2 || Math.abs(py) > 2.4) return false
    const i = store.count++
    const phi = Math.atan(px * span) / pair.arc
    store.x[i] = phi + (right ? pair.turn : 0)
    store.y[i] = (py * 0.5) / pair.aspect
    store.z[i] = Math.log2(d / camera.range) * 0.135
    store.id[i] = i
    return true
  }
  for (const { count, center, axes, scale, kind, rgb } of garden.leaves) {
    for (let j = 0; j < count; j++) {
      const i = 3 * j,
        o = stride * store.count
      if (!mark(center[i], center[i + 1], center[i + 2])) continue
      store.data[o] = center[i]
      store.data[o + 1] = center[i + 1]
      store.data[o + 2] = center[i + 2]
      for (let k = 0; k < 6; k++) store.data[o + 3 + k] = axes[6 * j + k] * scale
      // Use the fractional part of the species tag to transport the
      // baked light at each stem without adding a third instance buffer.
      const exposure = 0.4 * rgb[i] + 0.48 * rgb[i + 1] + 0.12 * rgb[i + 2]
      store.data[o + 9] = (kind === 'maple' ? 1 : 0) + exposure / 512
    }
  }
  return store
}

// Split along world axes, in lockstep. Nearby patches keep travelling together
// even when a room and its successor have very different vertex densities.
function match(left: Field, right: Field, turn: number) {
  const output = new Float32Array((left.count + right.count) * 20)
  let at = 0
  const patches = [0]
  function emit(a: number, b: number) {
    const i = at++ * 20
    for (let k = 0; k < stride; k++) {
      output[i + k] = left.data[stride * a + k]
      output[i + stride + k] = right.data[stride * b + k]
    }
  }
  function group(a: number, ae: number, b: number, be: number, depth: number, cluster = false) {
    const m = ae - a,
      n = be - b
    // Stop each patch at the actual fork in the spatial partition.
    // Two successive storage ranges can be on opposite sides of the tree.
    const small = Math.max(m, n) <= 96
    if (depth >= 22 || Math.min(m, n) < 3 || Math.max(m, n) < 8) {
      const total = Math.max(m, n)
      for (let i = 0; i < total; i++) {
        const offset = at * 20
        emit(left.id[a + Math.floor((i * m) / total)], right.id[b + Math.floor((i * n) / total)])
        distribute(output, offset, i, total, m)
        distribute(output, offset + 10, i, total, n)
      }
      if (!cluster) {
        while (at - patches[patches.length - 1] > 96) patches.push(patches[patches.length - 1] + 96)
        patches.push(at)
      }
      return
    }
    let dx = 0,
      dy = 0,
      dz = 0
    // Measure the shape of each individual cloud. Their separation is
    // not a useful splitting axis once the camera sectors are disjoint.
    for (let s = 0; s < 2; s++) {
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity,
        z0 = Infinity,
        z1 = -Infinity
      const f = s ? right : left,
        end = s ? be : ae
      for (let i = s ? b : a; i < end; i++) {
        const j = f.id[i],
          u = f.x[j],
          v = f.y[j],
          w = f.z[j]
        x0 = Math.min(x0, u)
        x1 = Math.max(x1, u)
        y0 = Math.min(y0, v)
        y1 = Math.max(y1, v)
        z0 = Math.min(z0, w)
        z1 = Math.max(z1, w)
      }
      dx += x1 - x0
      dy += y1 - y0
      dz += z1 - z0
    }
    const key = dx >= dy && dx >= dz ? 'x' : dy >= dz ? 'y' : 'z'
    const ac = (a + ae) >> 1
    const bc = (b + be) >> 1
    select(left.id, left[key], a, ae, ac)
    select(right.id, right[key], b, be, bc)
    group(a, ac, b, bc, depth + 1, small || cluster)
    group(ac, ae, bc, be, depth + 1, small || cluster)
    if (small && !cluster) patches.push(at)
  }

  // Give the outer boughs real partners too. Split both forests into
  // three angular sectors, keeping some partners at either extreme even
  // when a species is missing at one side of the original composition.
  function sectors(f: Field, lo: number, hi: number) {
    const min = Math.ceil((hi - lo) * 0.19)
    const bound = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
    let front = 0,
      back = 0
    for (let i = lo; i < hi; i++) {
      const u = f.x[f.id[i]]
      if (u < turn - 0.397) front++
      if (u < 0.397) back++
    }
    const x = bound(lo + front, lo + min, hi - 2 * min)
    const y = bound(lo + back, x + min, hi - min)
    select(f.id, f.x, lo, hi, x)
    select(f.id, f.x, x, hi, y)
    return [lo, x, y, hi]
  }
  function grove(a: number, ae: number, b: number, be: number) {
    if (Math.min(ae - a, be - b) < 20) {
      group(a, ae, b, be, 0)
      return
    }
    const l = sectors(left, a, ae),
      r = sectors(right, b, be)
    for (let j = 0; j < 3; j++) group(l[j], l[j + 1], r[j], r[j + 1], 0)
  }
  if (!left.count || !right.count) throw Error('Missing tree geometry')
  grove(0, left.count, 0, right.count)
  return { branches: output.slice(0, at * 20), patches }
}

export function canopy(pair: Pair) {
  return match(project(pair.a, pair.start, pair, false), project(pair.b, pair.end, pair, true), pair.turn)
}
