import type { Pair, Pose, Solid } from './pair.ts'

// A shared framework of rows and columns passes through the Blender
// buildings. Each corner has one trajectory, reused by every adjacent
// panel. There are no per-face destinations or loose edge samples.
type Side = { x: number; y: number; z: number }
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
// Parallel beams converge in the photograph but agree in homogeneous
// camera coordinates. Vote by projected length for the vanishing point
// of the facade. Use its family of lines as the rows of the shared mesh.
function framework() {
  type Direction = { k: number; m: number; weight: number; rows: number[] }
  const directions = new Map<number, Direction>()
  const posts: number[] = []
  function edge(a: Side, b: Side) {
    const dx = b.x - a.x,
      dy = b.y - a.y
    if (Math.abs(dy) > 0.115 && Math.abs(dx) < 0.009 * Math.abs(dy)) {
      posts.push((a.x + b.x) * 0.5, Math.abs(dy))
      return
    }
    if (Math.abs(dx) < 0.1 || Math.abs(dy) > Math.abs(dx) * 0.93) return
    const amount = Math.min(0.59, Math.max(a.x, b.x)) - Math.max(-0.59, Math.min(a.x, b.x))
    if (amount < 0.09) return
    const x = b.x * a.z - a.x * b.z
    const k = (b.y * a.z - a.y * b.z) / x,
      m = (b.z - a.z) / x
    if (!Number.isFinite(k + m) || Math.abs(k) > 0.48 || Math.abs(m) > 0.65) return
    const id = Math.round(40 * k) * 100 + Math.round(40 * m)
    let axis = directions.get(id)
    if (!axis) {
      axis = { k: 0, m: 0, weight: 0, rows: [] }
      directions.set(id, axis)
    }
    axis.k += k * amount
    axis.m += m * amount
    axis.weight += amount
    axis.rows.push(a.y - (a.x * dy) / dx, amount)
  }
  function finish() {
    let main: Direction | undefined
    for (const d of directions.values()) if (!main || d.weight > main.weight) main = d
    if (!main || main.weight < 2.8) return { k: 0, m: 0, rows: [], posts }
    return { k: main.k / main.weight, m: main.m / main.weight, rows: main.rows, posts }
  }
  return { edge, finish }
}

// Place two knots on either side of a structural edge. Their order never
// changes, even where a colonnade projects to less than a cell in width.
function align(axis: Float64Array, guides: number[]) {
  const shift = new Float64Array(axis.length)
  const weight = new Float64Array(axis.length)
  for (let i = 0; i < guides.length; i += 2) {
    const location = guides[i]
    let lo = 0,
      hi = axis.length - 1
    if (location <= axis[lo] || location >= axis[hi]) continue
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1
      if (axis[mid] < location) lo = mid
      else hi = mid
    }
    const step = axis[hi] - axis[lo]
    for (let k = lo; k <= hi; k++) {
      const d = location - axis[k] + (k === lo ? -0.08 : 0.08) * step
      const w = Math.min(1, guides[i + 1]) / (0.12 + Math.abs(d / step))
      shift[k] += d * w
      weight[k] += w
    }
  }
  const original = axis.slice()
  for (let i = 1; i < axis.length - 1; i++) {
    const offset = shift[i] / (0.18 + weight[i])
    const d = 0.42 * Math.min(original[i] - original[i - 1], original[i + 1] - original[i])
    axis[i] += Math.max(-d, Math.min(d, offset))
  }
}

function index(shapes: Solid[], pose: Pose) {
  const beams = framework()
  const faces: Side[] = []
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
      beams.edge(a, b)
      beams.edge(b, c)
      beams.edge(c, a)
      faces.push(a, b, c)
    }
  }
  return { ...beams.finish(), faces }
}

// Rasterize the source triangles directly onto the structural grid. The
// columns are sorted even after alignment. Rows are linear in each column,
// apart from a shift of at most 0.42 cells at beams. Walking this short
// range avoids building and depth-sorting a separate face list per ray.
function fitPanels(chart: ReturnType<typeof index>, u: Float64Array, v: Float64Array, far: number) {
  const nx = u.length,
    ny = v.length
  const { k, m, faces } = chart
  const scale = (ny - 1) / (v[ny - 1] - v[0])
  const inverse = new Float64Array(nx * ny)
  const offset = Float64Array.from(u, (x) => Math.max(-0.68, Math.min(0.68, x)))
  const row = (x: number, y: number) => v[y] + offset[x] * (k + m * v[y])
  function firstColumn(left: number) {
    let lo = 0,
      hi = nx
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (u[mid] < left) lo = mid + 1
      else hi = mid
    }
    return lo
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2]
    const x0 = Math.min(a.x, b.x, c.x),
      x1 = Math.max(a.x, b.x, c.x)
    // Tolerance matches the barycentric bounds below, including narrow
    // triangles within one ULP of a sampled edge.
    const hx = (x1 - x0) * 0.000021 + 1e-14
    const left = firstColumn(x0 - hx)
    if (left === nx || u[left] > x1 + hx) continue
    const y0 = Math.min(a.y, b.y, c.y),
      y1 = Math.max(a.y, b.y, c.y)
    const hy = (y1 - y0) * 0.000021 + 1e-14
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - a.x,
      ey = c.y - a.y
    const area = dx * ey - dy * ex
    const px = ey / area,
      py = -ex / area,
      rx = -dy / area,
      ry = dx / area
    const nearest = Math.max(a.z, b.z, c.z)
    for (let x = left; x < nx && u[x] <= x1 + hx; x++) {
      const du = u[x] - a.x
      const lo = (y0 - hy - k * offset[x]) / (1 + m * offset[x])
      const start = Math.max(0, Math.floor((lo - v[0]) * scale - 0.42))
      for (let y = start; y < ny; y++) {
        const h = row(x, y)
        if (h > y1 + hy) break
        if (Math.abs(h) > 0.8 || h < y0 - hy) continue
        const j = y * nx + x
        if (nearest < inverse[j]) continue
        const dv = h - a.y
        const s = px * du + py * dv
        if (s < -0.00001 || s > 1.00001) continue
        const t = rx * du + ry * dv
        if (t < -0.00001 || s + t > 1.00001) continue
        // Reciprocal camera depth is affine across the projected face.
        inverse[j] = Math.max(inverse[j], (1 - s - t) * a.z + s * b.z + t * c.z)
      }
    }
  }
  const depths = new Float32Array(inverse.length)
  for (let i = 0; i < depths.length; i++) depths[i] = inverse[i] > 0 ? Math.min(far, 1 / inverse[i]) : far
  return { depths, row }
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
  const left = index(A, start),
    right = index(B, end)
  let lo = bottom,
    hi = 0.605
  for (const { k, m } of [left, right])
    for (const x of [-0.68, 0.68]) {
      lo = Math.min(lo, (bottom - k * x) / (1 + m * x))
      hi = Math.max(hi, (0.605 - k * x) / (1 + m * x))
    }
  const samples = Math.min(192, Math.round(152 * Math.sqrt(aspect)))
  const nx = Math.ceil((2 * width + turn) * samples) + 1
  const ny = Math.ceil(((hi - lo) * samples) / aspect) + 1
  const grid = (chart: ReturnType<typeof index>, pose: Pose, right: boolean) => {
    const xyz = unproject(pose)
    const far = pose.range * 6.4
    const u = Float64Array.from({ length: nx }, (_, i) => {
      const x = (i / (nx - 1)) * (2 * width + turn) - width
      return right ? -azimuth(turn - x) : azimuth(x)
    })
    const v = Float64Array.from({ length: ny }, (_, i) => lo + (i * (hi - lo)) / (ny - 1))
    align(v, chart.rows)
    align(u, chart.posts)
    const { depths, row } = fitPanels(chart, u, v, far)
    fit(depths, nx, ny)
    const points = new Float32Array(nx * ny * 3)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x
        xyz(u[x], row(x, y), depths[i], points, 3 * i)
      }
    return { points, depths, far }
  }
  const a = grid(left, start, false)
  const b = grid(right, end, true)
  const panels = new Float32Array((nx - 1) * (ny - 1) * 40)
  let at = 0
  const sky = (i: number) => a.depths[i] >= a.far * 0.999 && b.depths[i] >= b.far * 0.999
  function face(j: number, l: number, r: number, x: number, y: number) {
    // Keep closely spaced samples for the geometry while exposing the
    // coarser construction grid. Both faces share the same hidden diagonal.
    const code = 4 + (x % 3 ? 0.125 : 0) + (y % 3 ? 0.25 : 0)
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
