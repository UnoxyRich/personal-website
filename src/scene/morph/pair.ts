import { balustrade, railing, screens } from './joinery.ts'
// Match real triangle and instance buffers before a turn. All positions remain
// in their original Blender coordinate systems, including the off-axis shots.
// The renderer can move either eye after this work has finished.
import { ornaments, pendants } from './lathe.ts'
import { architecture } from './shell.ts'
import type { Grove } from '../space.ts'
export type Solid = { name: string; position: Float32Array; index: Uint16Array }
export type Garden = { id: string; solids: Solid[]; leaves: Grove[] }
export type Pose = { clip: number[]; range: number }
export type Pair = { a: Garden; b: Garden; start: Pose; end: Pose; arc: number; turn: number; aspect: number }
export type Transport = {
  faces: Float32Array
  branches: Float32Array
  matched: number
  sprouts: number
}

type Field = {
  id: Uint32Array
  // Angular bearing in the shared world, elevation, and logarithmic range.
  x: Float32Array
  y: Float32Array
  z: Float32Array
  section: Uint8Array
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
    section: new Uint8Array(size),
    data: new Float32Array(size * stride),
    count: 0,
  }
}
const trees = new Set([
  'bark',
  'twig',
  'spray',
  'far',
  'high',
  'filigree',
  'shoots',
  'fork',
  'rain',
  'boughs',
  'glossy',
  'ferns',
  'hamamelis',
  'grasses',
  'groundcover',
  'berries',
  'fern',
])
const lamps: Record<string, string[]> = {
  '03': ['lantern'],
  '07': ['paper'],
  '05': ['crest'],
  '06': ['veranda-lamp'],
  '01': ['andon'],
  '04': ['tea'],
  '02': ['copper'],
  '08': ['gold'],
  '09': ['parasol'],
}
function project(garden: Garden, camera: Pose, pair: Pair, right: boolean, leaves: boolean) {
  const m = camera.clip,
    span = Math.tan(0.5 * pair.arc)
  const { solids } = garden
  let store = field(
    leaves
      ? garden.leaves.reduce((n, v) => n + v.count, 0)
      : 42000 + solids.reduce((n, v) => n + v.index.length / 3, 0),
  )
  const mark = (x: number, y: number, z: number, section: number) => {
    const d = m[3] * x + m[7] * y + m[11] * z + m[15]
    if (d < 0.035) return false
    const px = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
    const py = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
    if (store.count === store.id.length) {
      const grown = field(store.count * 2)
      for (const key of ['id', 'x', 'y', 'z', 'data', 'section'] as const) grown[key].set(store[key])
      grown.count = store.count
      store = grown
    }
    const i = store.count++
    const phi = Math.atan(px * span) / pair.arc
    store.x[i] = phi + (right ? pair.turn : 0)
    store.y[i] = (py * 0.5) / pair.aspect
    store.z[i] = Math.log2(d / camera.range) * 0.135
    store.section[i] = section
    store.id[i] = i
    return true
  }
  if (leaves) {
    for (const { count, center, axes, scale, kind } of garden.leaves) {
      for (let j = 0; j < count; j++) {
        const i = 3 * j,
          o = stride * store.count
        if (!mark(center[i], center[i + 1], center[i + 2], 0)) continue
        store.data[o] = center[i]
        store.data[o + 1] = center[i + 1]
        store.data[o + 2] = center[i + 2]
        for (let k = 0; k < 6; k++) store.data[o + 3 + k] = axes[6 * j + k] * scale
        store.data[o + 9] = kind === 'maple' ? 1 : 0
      }
    }
  } else {
    // Keep the original planes, refining only long faces. A single
    // unsplit triangle from the table can span several turns of a railing.
    const sx = 1 / (2 * pair.aspect)
    type Point = { x: number; y: number; z: number; u: number; v: number; d: number }
    const point = (x: number, y: number, z: number) => {
      const d = m[3] * x + m[7] * y + m[11] * z + m[15],
        w = Math.max(0.02, d)
      return {
        x,
        y,
        z,
        d,
        u: (0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12])) / w,
        v: (sx * (m[1] * x + m[5] * y + m[9] * z + m[13])) / w,
      }
    }
    const bisect = (a: Point, b: Point) => {
      const t = a.d <= 0 || b.d <= 0 ? 0.5 : a.d / (a.d + b.d)
      return point(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y), a.z + t * (b.z - a.z))
    }
    const size = (a: Point, b: Point) => (a.u - b.u) ** 2 + (a.v - b.v) ** 2
    const aspect = pair.aspect
    const cutX = 0.64,
      cutY = 0.66 / aspect
    function facet(a: Point, b: Point, c: Point, section: number, limit: number, depth: number) {
      if (Math.max(a.d, b.d, c.d) < 0.06) return
      if (
        Math.min(a.d, b.d, c.d) > 0 &&
        (Math.max(a.u, b.u, c.u) < -cutX ||
          Math.min(a.u, b.u, c.u) > cutX ||
          Math.max(a.v, b.v, c.v) < -cutY ||
          Math.min(a.v, b.v, c.v) > cutY)
      )
        return
      const ab = size(a, b),
        bc = size(b, c),
        ca = size(c, a)
      if (Math.max(ab, bc, ca) > limit && depth < 23) {
        if (bc > ab && bc >= ca) {
          const k = a
          a = b
          b = c
          c = k
        } else if (ca > ab && ca > bc) {
          const k = a
          a = c
          c = b
          b = k
        }
        const d = bisect(a, b)
        facet(a, d, c, section, limit, depth + 1)
        facet(d, b, c, section, limit, depth + 1)
        return
      }
      const o = store.count * stride
      if (!mark((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, section)) return
      const v = store.data
      v[o] = a.x
      v[o + 1] = a.y
      v[o + 2] = a.z
      v[o + 3] = b.x
      v[o + 4] = b.y
      v[o + 5] = b.z
      v[o + 6] = c.x
      v[o + 7] = c.y
      v[o + 8] = c.z
      v[o + 9] = section
    }
    for (const { name, position: v, index } of solids) {
      const section = 1
      if (name === 'steam') continue
      const limit = 0.071 ** 2
      const cloud: Point[] = []
      for (let j = 0; j < v.length; j += 3) cloud.push(point(v[j], v[j + 1], v[j + 2]))
      for (let j = 0; j < index.length; j += 3)
        facet(cloud[index[j]], cloud[index[j + 1]], cloud[index[j + 2]], section, limit, 0)
    }
  }
  return store
}

function partition(
  id: Uint32Array,
  values: Float32Array | Uint8Array,
  begin: number,
  end: number,
  cut: number,
) {
  let a = begin,
    b = end - 1
  while (a <= b) {
    if (values[id[a]] < cut) a++
    else {
      const v = id[b]
      id[b--] = id[a]
      id[a] = v
    }
  }
  return a
}

// Split along world axes, in lockstep. Nearby patches keep travelling together
// even when a room and its successor have very different vertex densities.
function match(left: Field, right: Field, turn: number, leaves: boolean) {
  const output = new Float32Array((left.count + right.count) * 20)
  let at = 0,
    matched = 0
  function emit(a: number, b: number) {
    const i = at * 20
    if (a >= 0) for (let k = 0; k < 10; k++) output[i + k] = left.data[stride * a + k]
    else output[i + 9] = -1
    if (b >= 0) for (let k = 0; k < 10; k++) output[i + 10 + k] = right.data[stride * b + k]
    else output[i + 19] = -1
    if (a >= 0 && b >= 0) matched++
    at++
  }
  function group(a: number, ae: number, b: number, be: number, depth: number) {
    const m = ae - a,
      n = be - b
    if (!m || !n) {
      for (let i = a; i < ae; i++) emit(left.id[i], -1)
      for (let i = b; i < be; i++) emit(-1, right.id[i])
      return
    }
    if (depth >= 22 || Math.min(m, n) < 4 || Math.max(m, n) < 12) {
      const total = Math.max(m, n)
      for (let i = 0; i < total; i++)
        emit(left.id[a + Math.floor((i * m) / total)], right.id[b + Math.floor((i * n) / total)])
      return
    }
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity
    for (let s = 0; s < 2; s++) {
      const f = s ? right : left,
        end = s ? be : ae
      for (let i = s ? b : a; i < end; i++) {
        const j = f.id[i],
          u = f.x[j],
          v = f.y[j],
          w = f.z[j]
        x0 = Math.min(u, x0)
        x1 = Math.max(u, x1)
        y0 = Math.min(v, y0)
        y1 = Math.max(v, y1)
        z0 = Math.min(w, z0)
        z1 = Math.max(w, z1)
      }
    }
    const dx = x1 - x0,
      dy = y1 - y0,
      dz = z1 - z0
    const key = dx >= dy && dx >= dz ? 'x' : dy >= dz ? 'y' : 'z'
    const cut = 0.5 * (key === 'x' ? x0 + x1 : key === 'y' ? y0 + y1 : z0 + z1)
    const ap = partition(left.id, left[key], a, ae, cut)
    const bp = partition(right.id, right[key], b, be, cut)
    if (ap === a || ap === ae || bp === b || bp === be) {
      // No common splitting plane here. Separate by rank inside each cloud.
      const al = left.id.subarray(a, ae),
        bl = right.id.subarray(b, be)
      al.sort((i, j) => left[key][i] - left[key][j])
      bl.sort((i, j) => right[key][i] - right[key][j])
      const ac = (a + ae) >> 1,
        bc = (b + be) >> 1
      group(a, ac, b, bc, depth + 1)
      group(ac, ae, bc, be, depth + 1)
    } else {
      group(a, ap, b, bp, depth + 1)
      group(ap, ae, bp, be, depth + 1)
    }
  }

  // Exterior geometry is already on the correct side of the viewer. It
  // continues past the frustum while its neighbours change shape.
  const margin = leaves ? -0.009 : -0.012
  let a = partition(left.id, left.x, 0, left.count, turn - 0.5 + margin)
  let b = 0
  const stop = partition(right.id, right.x, 0, right.count, 0.5 - margin)
  for (let i = 0; i < a; i++) emit(left.id[i], -1)
  for (let i = stop; i < right.count; i++) emit(-1, right.id[i])
  for (let s = 0; s < 2; s++) {
    const ae = partition(left.id, left.section, a, left.count, s + 1)
    const be = partition(right.id, right.section, b, stop, s + 1)
    group(a, ae, b, be, 0)
    a = ae
    b = be
  }
  return { data: output.slice(0, at * 20), matched }
}

export function pairMeshes(original: Pair): Transport {
  const { a, b } = original
  const pieces = (g: Garden) => g.solids.filter((s) => lamps[g.id].includes(s.name))
  const fa = pieces(a),
    fb = pieces(b)
  const lights = a.id === '03' ? pendants(fa, fb) : ornaments(fa[0], fb[0])
  const natural = (g: Garden) => ({ ...g, solids: g.solids.filter(({ name }) => trees.has(name)) })
  const built = (g: Garden) =>
    g.solids.filter(({ name }) => name !== 'steam' && !trees.has(name) && !lamps[g.id].includes(name))
  const detail: Float32Array[] = []
  let buildingsA = built(a),
    buildingsB = built(b)
  const treesA = natural(a)
  if (a.id === '03') {
    const veranda = b.solids.find((s) => s.name === 'veranda')!
    const front = railing(veranda, a.solids.find((s) => s.name === 'water')!)
    detail.push(front.facets)
    buildingsB = buildingsB.map((s) => (s.name === 'veranda' ? front.eaves : s))
    const doors = (s: Solid) => {
      if (!['shoji', 'paper', 'fern', 'wood'].includes(s.name)) return s
      const door = screens(s, veranda)
      detail.push(door.facets)
      return door.rear
    }
    buildingsA = buildingsA.filter((s) => s.name !== 'water').map(doors)
    treesA.solids = treesA.solids.map(doors)
  }
  if (a.id === '07') {
    const joint = balustrade(
      buildingsA.find((s) => s.name === 'veranda')!,
      buildingsB.find((s) => s.name === 'rail')!,
    )
    detail.push(joint.facets)
    buildingsA = buildingsA.map((s) => (s.name === 'veranda' ? joint.a : s))
    buildingsB = buildingsB.map((s) => (s.name === 'rail' ? joint.b : s))
  }
  const shell = architecture(original, buildingsA, buildingsB)
  const pair = { ...original, a: treesA, b: natural(b) }
  const couple = (leaves: boolean) =>
    match(
      project(pair.a, pair.start, pair, false, leaves),
      project(pair.b, pair.end, pair, true, leaves),
      pair.turn,
      leaves,
    )
  const faces = couple(false),
    branches = couple(true)
  const buffers = [shell, faces.data, lights, ...detail]
  const combined = new Float32Array(buffers.reduce((n, v) => n + v.length, 0))
  let offset = 0
  for (const buffer of buffers) {
    combined.set(buffer, offset)
    offset += buffer.length
  }
  return { faces: combined, branches: branches.data, matched: faces.matched, sprouts: branches.matched }
}
