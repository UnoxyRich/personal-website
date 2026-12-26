import Delaunator from 'delaunator'
import type { Pair, Pose, Solid } from './pair.ts'

// The two gardens have unrelated topology. Use the vertices and edge
// samples of both solids as knots in a common angular parameterisation.
// Each knot is evaluated on a real face of each mesh, independently of
// textures, device pixel density and camera movement.
type Side = { x: number; y: number; z: number }
type Triangle = { a: Side; b: Side; c: Side; z: number; px: number; py: number; rx: number; ry: number }
const cells = 96
const cell = (x: number) => Math.min(cells - 1, Math.max(0, Math.floor((x + 0.68) * (cells / 1.36))))
const side = (m: number[], v: Float32Array, i: number): Side => {
  const x = v[i],
    y = v[i + 1],
    z = v[i + 2]
  const w = m[3] * x + m[7] * y + m[11] * z + m[15]
  return {
    x: (0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12])) / w,
    y: (0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13])) / w,
    z: 1 / w,
  }
}
function index(shapes: Solid[], pose: Pose, step: (u: number, v: number) => void) {
  const buckets: Triangle[][] = Array.from({ length: cells * cells }, () => [])
  for (const shape of shapes) {
    const cloud: Side[] = []
    for (let h = 0; h < shape.position.length; h += 3) cloud.push(side(pose.clip, shape.position, h))
    const ids = shape.index
    const segment = (a: Side, b: Side) => {
      const dx = b.x - a.x,
        dy = b.y - a.y
      const count = Math.min(75, Math.ceil(89 * Math.hypot(dx, dy)))
      for (let j = 0; j < count; j++) step(a.x + (dx * j) / count, a.y + (dy * j) / count)
    }
    for (let h = 0; h < ids.length; h += 3) {
      const a = cloud[ids[h]],
        b = cloud[ids[h + 1]],
        c = cloud[ids[h + 2]]
      if (Math.min(a.z, b.z, c.z) <= 0) continue
      const u0 = Math.min(a.x, b.x, c.x),
        u1 = Math.max(a.x, b.x, c.x)
      const v0 = Math.min(a.y, b.y, c.y),
        v1 = Math.max(a.y, b.y, c.y)
      if (u0 > 0.68 || u1 < -0.68 || v0 > 0.68 || v1 < -0.68) continue
      const dx = b.x - a.x,
        dy = b.y - a.y,
        ex = c.x - a.x,
        ey = c.y - a.y
      const area = dx * ey - dy * ex
      if (Math.abs(area) < 2e-10) continue
      const face = {
        a,
        b,
        c,
        px: ey / area,
        py: -ex / area,
        rx: -dy / area,
        ry: dx / area,
        z: Math.max(a.z, b.z, c.z),
      }
      const x0 = cell(u0),
        x1 = cell(u1),
        y0 = cell(v0),
        y1 = cell(v1)
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) buckets[y * cells + x].push(face)
      segment(a, b)
      segment(b, c)
      segment(c, a)
    }
  }
  for (const bucket of buckets) bucket.sort((a, b) => b.z - a.z)
  // Intersect the mesh along one bearing. The inverse w is affine across
  // the face, so the resulting position lies on the original triangle.
  return (u: number, v: number) => {
    const here = buckets[cell(v) * cells + cell(u)]
    let depth = 0
    for (let h = 0; h < here.length; h++) {
      const f = here[h]
      if (f.z < depth) break
      const du = u - f.a.x,
        dv = v - f.a.y
      const s = f.px * du + f.py * dv
      if (s < -0.00001 || s > 1.00001) continue
      const t = f.rx * du + f.ry * dv
      if (t < -0.00001 || s + t > 1.00001) continue
      depth = Math.max(depth, (1 - s - t) * f.a.z + s * f.b.z + t * f.c.z)
    }
    return depth > 0 ? 1 / depth : 0
  }
}
function unproject(pose: Pose) {
  const m = pose.clip
  // Invert the rows that take a world position to clip x, y and w.
  const a = m[0],
    b = m[4],
    c = m[8],
    d = m[1],
    e = m[5],
    f = m[9],
    g = m[3],
    h = m[7],
    i = m[11]
  const x0 = e * i - f * h,
    x1 = c * h - b * i,
    x2 = b * f - c * e
  const y0 = f * g - d * i,
    y1 = a * i - c * g,
    y2 = c * d - a * f
  const z0 = d * h - e * g,
    z1 = b * g - a * h,
    z2 = a * e - b * d
  const s = 1 / (a * x0 + b * y0 + c * z0)
  return (u: number, v: number, w: number, out: Float32Array, l: number) => {
    const x = 2 * u * w - m[12],
      y = 2 * v * w - m[13],
      z = w - m[15]
    out[l] = s * (x0 * x + x1 * y + x2 * z)
    out[l + 1] = s * (y0 * x + y1 * y + y2 * z)
    out[l + 2] = s * (z0 * x + z1 * y + z2 * z)
  }
}
export function architecture(pair: Pair, A: Solid[], B: Solid[]) {
  const { arc, turn, start, end, aspect } = pair
  const k = 2 * Math.tan(0.5 * arc)
  const points: number[] = []
  // At the end of the return turn the near edge of the water sits less
  // than a metre from the eye. Allow the full lateral pointer excursion.
  const water = pair.b.id === '03'
  const width = water ? 0.708 : 0.585
  const bottom = water ? -0.758 : -0.605
  const occupied = new Set<number>()
  const add = (x: number, y: number) => {
    if (y < bottom || y > 0.605 || x < -width || x > turn + width) return
    const density = water && y < -0.115 ? 94 : 206
    const key = Math.round(((y + 0.7) * density) / aspect) * 4096 + Math.round((x + 0.6) * density)
    if (occupied.has(key)) return
    occupied.add(key)
    points.push(x, y / aspect)
  }
  const angle = (u: number) => Math.atan(u * k) / arc
  const back = (x: number) => Math.tan(arc * x) / k
  // Extend the chart smoothly into the parts rotating out of view. Avoid
  // a cut line where the two cameras' original viewing cones intersect.
  const edge = 0.245,
    extent = water ? 0.607 : 0.359
  const contract = (x: number) => (x < edge ? x : edge + extent * (1 - Math.exp((edge - x) / extent)))
  const expand = (x: number) =>
    x < edge ? x : edge - extent * Math.log(Math.max(0.001, 1 - (x - edge) / extent))
  const first = index(A, start, (u, v) => add(expand(angle(u)), v))
  const last = index(B, end, (u, v) => add(turn - expand(-angle(u)), v))
  let seed = 33133
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let y = bottom + 0.005; y <= 0.6; y += 0.021 * aspect) {
    for (let x = -width + 0.015; x <= width - 0.015 + turn; x += 0.021) {
      add(x + 0.016 * random(), y + 0.016 * aspect * random())
    }
  }
  const coords = new Float64Array(points)
  const tri = new Delaunator(coords).triangles
  const xyzA = unproject(start),
    xyzB = unproject(end)
  const out = new Float32Array((coords.length / 2) * 8)
  for (let j = 0; j < coords.length; j += 2) {
    const x = coords[j],
      y = coords[j + 1] * aspect
    const ua = back(contract(x)),
      ub = back(-contract(turn - x))
    const l = 4 * j
    const a = first(ua, y),
      b = last(ub, y)
    xyzA(ua, y, a || start.range * 6, out, l)
    xyzB(ub, y, b || end.range * 6, out, l + 4)
    out[l + 3] = a ? 0 : 1
    out[l + 7] = b ? 0 : 1
  }
  const data = new Float32Array(Math.ceil(tri.length / 3) * 20)
  let count = 0
  for (let j = 0; j < tri.length; j += 3) {
    const a = tri[j] * 8,
      b = tri[j + 1] * 8,
      c = tri[j + 2] * 8
    if (
      out[a + 3] !== 0 &&
      out[a + 7] !== 0 &&
      out[b + 3] !== 0 &&
      out[b + 7] !== 0 &&
      out[c + 3] !== 0 &&
      out[c + 7] !== 0
    )
      continue
    const o = count++ * 20
    for (let d = 0; d < 2; d++) {
      const f = d * 4,
        h = o + d * 10
      data[h + 9] = 4 + (out[a + f + 3] + out[b + f + 3] + out[c + f + 3]) / 3
      for (let n = 0; n < 3; n++) {
        data[h + n] = out[a + f + n]
        data[h + 3 + n] = out[b + f + n]
        data[h + 6 + n] = out[c + f + n]
      }
    }
  }
  return data.slice(0, count * 20)
}
