import { trunks } from './trunks.ts'
import { distribute, select } from './balance.ts'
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
    if (leaves && (Math.abs(px) > 2.2 || Math.abs(py) > 2.4)) return false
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
    for (const { count, center, axes, scale, kind, rgb } of garden.leaves) {
      for (let j = 0; j < count; j++) {
        const i = 3 * j,
          o = stride * store.count
        if (!mark(center[i], center[i + 1], center[i + 2], 0)) continue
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
      v[o + 9] = 1
    }
    for (const { name, position: v, index } of solids) {
      const section = name === 'bark' || name === 'boughs' ? 0 : 1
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
  let at = 0
  function emit(a: number, b: number) {
    const i = at++ * 20
    for (let k = 0; k < stride; k++) {
      output[i + k] = left.data[stride * a + k]
      output[i + stride + k] = right.data[stride * b + k]
    }
  }
  function group(a: number, ae: number, b: number, be: number, depth: number) {
    const m = ae - a,
      n = be - b
    if (depth >= 22 || Math.min(m, n) < 3 || Math.max(m, n) < 8) {
      const total = Math.max(m, n)
      for (let i = 0; i < total; i++) {
        const offset = at * 20
        emit(left.id[a + Math.floor((i * m) / total)], right.id[b + Math.floor((i * n) / total)])
        distribute(output, offset, i, total, m, leaves)
        distribute(output, offset + 10, i, total, n, leaves)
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
    group(a, ac, b, bc, depth + 1)
    group(ac, ae, bc, be, depth + 1)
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
  const la = partition(left.id, left.section, 0, left.count, 1)
  const rb = partition(right.id, right.section, 0, right.count, 1)
  if (Math.min(la, rb, left.count - la, right.count - rb) > 20) {
    grove(0, la, 0, rb)
    grove(la, left.count, rb, right.count)
  } else grove(0, left.count, 0, right.count)
  return { data: output.slice(0, at * 20), matched: at }
}

export function pairMeshes(original: Pair): Transport {
  const { a, b } = original
  const models = (g: Garden) => (g === a && g.id === '09' ? ['stone'] : lamps[g.id])
  const pieces = (g: Garden) => g.solids.filter((s) => models(g).includes(s.name))
  const fa = pieces(a),
    fb = pieces(b)
  const lights =
    a.id === '03' ? pendants(fa, fb) : b.id === '03' ? pendants(fb, fa, true) : ornaments(fa[0], fb[0])
  const natural = (g: Garden) => ({ ...g, solids: g.solids.filter(({ name }) => trees.has(name)) })
  const built = (g: Garden) =>
    g.solids.filter(({ name }) => name !== 'steam' && !trees.has(name) && !models(g).includes(name))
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
  trunks(pair, detail)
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
