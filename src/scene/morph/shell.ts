import type { Pair, Pose, Solid } from './pair.ts'

// A shared framework of rows and columns passes through the Blender
// buildings. Each corner has one trajectory, reused by every adjacent
// panel. There are no per-face destinations or loose edge samples.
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
function index(shapes: Solid[], pose: Pose) {
  const buckets: Triangle[][] = Array.from({ length: cells * cells }, () => [])
  for (const shape of shapes) {
    const cloud: Side[] = []
    for (let h = 0; h < shape.position.length; h += 3) cloud.push(side(pose.clip, shape.position, h))
    const ids = shape.index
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
// Remove isolated hits (a finial, the tip of a tile, or a gap in a wall)
// that would pull a single joint several metres out of an otherwise
// planar surface. Leave supported corners, beams and rooflines in place.
function fit(depths: Float32Array, nx: number, ny: number) {
  const original = depths.slice()
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x
      const a = original[i - 1],
        b = original[i + 1]
      const c = original[i - nx],
        d = original[i + nx]
      const z = original[i]
      const lo = Math.min(a, b, c, d)
      const hi = Math.max(a, b, c, d)
      if (z < lo * 0.94 || z > hi * 1.06) depths[i] = (a + b + c + d - lo - hi) * 0.5
    }
  }
}

export function architecture(pair: Pair, A: Solid[], B: Solid[]) {
  const { arc, turn, start, end, aspect } = pair
  const k = 2 * Math.tan(0.5 * arc)
  // Extend the chart smoothly into the parts rotating out of view. The
  // return to the very near water plane needs a larger parallax margin.
  const water = pair.b.id === '03'
  const width = water ? 0.708 : 0.585
  const bottom = water ? -0.758 : -0.605
  const edge = 0.245,
    extent = water ? 0.607 : 0.359
  const azimuth = (x: number) =>
    Math.tan(arc * (x < edge ? x : edge + extent * (1 - Math.exp((edge - x) / extent)))) / k
  const samples = Math.min(152, Math.round(135 * Math.sqrt(aspect)))
  const nx = Math.ceil((2 * width + turn) * samples) + 1
  const ny = Math.ceil(((0.605 - bottom) * samples) / aspect) + 1
  const grid = (shapes: Solid[], pose: Pose, right: boolean) => {
    const sample = index(shapes, pose)
    const xyz = unproject(pose)
    const far = pose.range * 6.4
    const depths = new Float32Array(nx * ny)
    const u = Float64Array.from({ length: nx }, (_, i) => {
      const x = (i / (nx - 1)) * (2 * width + turn) - width
      return right ? -azimuth(turn - x) : azimuth(x)
    })
    const v = Float64Array.from({ length: ny }, (_, i) => bottom + (i * (0.605 - bottom)) / (ny - 1))
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const d = sample(u[x], v[y])
        depths[y * nx + x] = d > 0 ? Math.min(far, d) : far
      }
    fit(depths, nx, ny)
    const points = new Float32Array(nx * ny * 3)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x
        xyz(u[x], v[y], depths[i], points, 3 * i)
      }
    return { points, depths, far }
  }
  const a = grid(A, start, false)
  const b = grid(B, end, true)
  const panels = new Float32Array((nx - 1) * (ny - 1) * 40)
  let at = 0
  const sky = (i: number) => a.depths[i] >= a.far * 0.999 && b.depths[i] >= b.far * 0.999
  function face(j: number, l: number, r: number, x: number, y: number) {
    // Keep closely spaced samples for the geometry while exposing the
    // coarser construction grid. Both faces share the same hidden diagonal.
    const code = 4 + (x % 2) * 0.125 + (y % 2) * 0.25
    for (const { points } of [a, b]) {
      for (let d = 0; d < 3; d++) {
        panels[at + d] = points[3 * j + d]
        panels[at + d + 3] = points[3 * l + d]
        panels[at + d + 6] = points[3 * r + d]
      }
      panels[at + 9] = code
      at += 10
    }
  }
  for (let y = 0; y < ny - 1; y++)
    for (let x = 0; x < nx - 1; x++) {
      const i = y * nx + x
      if (sky(i) && sky(i + 1) && sky(i + nx) && sky(i + nx + 1)) continue
      face(i, i + nx, i + 1, x, y)
      face(i + nx + 1, i + 1, i + nx, x + 1, y + 1)
    }
  return panels.slice(0, at)
}
