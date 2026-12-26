import { Vector3 } from 'three'
import type { Pair, Pose, Solid } from './pair.ts'
import { components } from './components.ts'
import { connect } from './lathe.ts'

// The Blender trees are made of individually connected limbs. Use the
// silhouette area inside each wide camera to select the principal trunks.
type Limb = { faces: number[]; area: number; x: number }
function survey(tree: Solid, camera: Pose) {
  const p = tree.position,
    m = camera.clip
  const verts = Array.from({ length: p.length / 3 }, (_, j) => new Vector3().fromArray(p, j * 3))
  const projected = verts.map(({ x, y, z }) => {
    const d = m[3] * x + m[7] * y + m[11] * z + m[15]
    const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
    const v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
    return { u, v, inside: d > 0.025 && Math.abs(u) < 1.26 && Math.abs(v) < 1.26 }
  })
  const limbs: Limb[] = components(tree)
    .map((faces) => {
      let area = 0,
        x = 0
      for (let i = 0; i < faces.length; i += 3) {
        const a = projected[faces[i]],
          b = projected[faces[i + 1]],
          c = projected[faces[i + 2]]
        if (!a.inside || !b.inside || !c.inside) continue
        const size = Math.abs((b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u))
        area += size
        x += (size * (a.u + b.u + c.u)) / 3
      }
      return { faces, area, x: area ? x / area : 0 }
    })
    .sort((a, b) => b.area - a.area)
  const main = limbs.filter((s) => s.faces.length >= 135 && s.area > 0.009)
  function rest(chosen: Limb[]) {
    let count = 0
    const index = new Uint16Array(tree.index.length)
    for (const limb of limbs)
      if (!chosen.includes(limb)) {
        index.set(limb.faces, count)
        count += limb.faces.length
      }
    return { ...tree, index: index.subarray(0, count) }
  }
  return { verts, projected, rest, main, camera }
}

type Scan = ReturnType<typeof survey>
type Edge = { to: number; length: number }
// Measure distance along the bark, not height above the ground. It gives
// a monotone coordinate even for low, bent or overhanging branches.
function geodesic(verts: Vector3[], faces: number[]) {
  const links = new Map<number, Edge[]>()
  const add = (a: number, b: number, length: number) => {
    const e = { to: b, length }
    const list = links.get(a)
    if (list) list.push(e)
    else links.set(a, [e])
  }
  for (let j = 0; j < faces.length; j += 3)
    for (let k = 0; k < 3; k++) {
      const a = faces[j + k],
        b = faces[j + ((k + 1) % 3)]
      const d = verts[a].distanceTo(verts[b])
      add(a, b, d)
      add(b, a, d)
    }
  const queued = new Uint8Array(verts.length)
  function reach(from: number) {
    const arrival = new Float64Array(verts.length).fill(Infinity)
    arrival[from] = 0
    const queue = [from]
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i]
      queued[id] = 0
      for (const { to, length } of links.get(id)!) {
        const candidate = arrival[id] + length
        if (candidate >= arrival[to]) continue
        arrival[to] = candidate
        if (!queued[to]) {
          queued[to] = 1
          queue.push(to)
        }
      }
    }
    let far = from
    for (const v of links.keys()) if (arrival[v] > arrival[far]) far = v
    return { far, arrival }
  }
  const base = reach(faces[0]).far
  const a = reach(base)
  const b = reach(a.far)
  const direction = verts[base].y < verts[a.far].y ? 1 : -1
  for (const v of links.keys()) a.arrival[v] = direction * (a.arrival[v] - b.arrival[v])
  return a.arrival
}

const sides = 20
const rows = 57
function tube(scan: Scan, { faces }: Limb) {
  const { verts, projected } = scan
  const distance = geodesic(verts, faces)
  let start = Infinity,
    finish = -Infinity
  for (const i of faces)
    if (projected[i].inside) {
      start = Math.min(start, distance[i])
      finish = Math.max(finish, distance[i])
    }
  const span = finish - start
  if (!(span > 1e-6)) return
  const slices = Array.from({ length: rows }, () => [] as Vector3[])
  // Intersect the edges with equally spaced contours of the distance
  // field. Each reconstructed section follows a real cut through the wood.
  for (let i = 0; i < faces.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const a = faces[i + j],
        b = faces[i + ((j + 1) % 3)]
      const u = ((distance[a] - start) / span) * rows - 0.5,
        v = ((distance[b] - start) / span) * rows - 0.5
      if (v <= u) continue
      const top = Math.min(rows, Math.ceil(v))
      for (let k = Math.max(0, Math.ceil(u)); k < top; k++)
        slices[k].push(new Vector3().lerpVectors(verts[a], verts[b], (k - u) / (v - u)))
    }
  if (slices.some((r) => r.length < 2)) return
  const centers = slices.map((points) => {
    const center = new Vector3()
    for (const v of points) center.add(v)
    return center.multiplyScalar(1 / points.length)
  })
  // Carry the radial frame along the centreline so neighbouring sections
  // share a seam and the branch can twist without folding inside out.
  const out = new Float32Array(3 * sides * rows)
  const x = new Vector3(),
    z = new Vector3(),
    v = new Vector3()
  for (let i = 0; i < rows; i++) {
    const tangent = new Vector3()
      .subVectors(centers[Math.min(rows - 1, i + 2)], centers[Math.max(0, i - 2)])
      .normalize()
    if (!i) x.crossVectors(tangent, new Vector3(0, 0, 1))
    x.addScaledVector(tangent, -tangent.dot(x))
    if (x.lengthSq() < 1e-10) x.crossVectors(tangent, new Vector3(0, 1, 0))
    x.normalize()
    z.crossVectors(x, tangent)
    const ring = slices[i]
      .map((point) => {
        v.subVectors(point, centers[i])
        return { point, angle: Math.atan2(v.dot(z), v.dot(x)) }
      })
      .sort((a, b) => a.angle - b.angle)
    const tau = 2 * Math.PI
    const first = ring[0],
      last = ring[ring.length - 1]
    ring.unshift({ point: last.point, angle: last.angle - tau })
    ring.push({ point: first.point, angle: first.angle + tau })
    let h = 0
    for (let j = 0; j < sides; j++) {
      const theta = (tau * j) / sides - Math.PI
      while (ring[h + 1].angle < theta) h++
      const a = ring[h],
        b = ring[h + 1]
      const weight = (theta - a.angle) / Math.max(1e-9, b.angle - a.angle)
      v.lerpVectors(a.point, b.point, weight).toArray(out, (i * sides + j) * 3)
    }
  }
  return out
}

type Stem = { limb: Limb; shape: Float32Array; foot: number; rooted: boolean }
function stems(scan: Scan) {
  const m = scan.camera.clip
  const list: Stem[] = []
  for (const limb of scan.main.slice(0, 11)) {
    const shape = tube(scan, limb)
    if (!shape) continue
    const foot = new Vector3()
    for (let j = 0; j < sides; j++) foot.add(new Vector3().fromArray(shape, 3 * j))
    const { x, y, z } = foot.multiplyScalar(1 / sides)
    const d = m[3] * x + m[7] * y + m[11] * z + m[15]
    const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
    const v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
    const rooted = v < -0.88 || (Math.abs(u) > 1 && v < -0.17)
    list.push({ limb, shape, foot: 0.4 * u + 0.6 * limb.x, rooted })
  }
  return list.sort((a, b) => a.foot - b.foot)
}

// A garden can have more visible trunks than its neighbour. Extra stems
// unfold from the centreline of a measured trunk. This leaves precisely
// one surface on every existing limb and no detached sawn-off bases.
function axis(stem: Stem) {
  const line = new Float32Array(stem.shape.length)
  const point = new Vector3(),
    sum = new Vector3()
  for (let i = 0; i < rows; i++) {
    sum.set(0, 0, 0)
    const start = i * sides * 3
    for (let j = 0; j < sides; j++) sum.add(point.fromArray(stem.shape, start + 3 * j))
    sum.multiplyScalar(1 / sides)
    for (let j = 0; j < sides; j++) sum.toArray(line, start + 3 * j)
  }
  return line
}

export function trunks(pair: Pair, detail: Float32Array[]) {
  const find = (solids: Solid[]) => solids.find((s) => s.name === 'bark' || s.name === 'boughs')!
  const left = find(pair.a.solids),
    right = find(pair.b.solids)
  const a = survey(left, pair.start),
    b = survey(right, pair.end)
  const first = stems(a),
    last = stems(b)
  const usedA: Limb[] = [],
    usedB: Limb[] = []
  function join(l: Stem[], r: Stem[]) {
    if (!l.length || !r.length) return
    const n = Math.max(l.length, r.length)
    function next(stems: Stem[], used: Limb[], i: number) {
      const f = stems[Math.floor((i * stems.length) / n)]
      if (used.includes(f.limb)) return axis(f)
      used.push(f.limb)
      return f.shape
    }
    for (let i = 0; i < n; i++) detail.push(connect(next(l, usedA, i), next(r, usedB, i), sides, 3))
  }
  const root = (s: Stem) => s.rooted
  if (first.some(root) && last.some(root)) {
    join(first.filter(root), last.filter(root))
    join(
      first.filter((f) => !f.rooted),
      last.filter((f) => !f.rooted),
    )
  } else join(first, last)
  pair.a.solids = pair.a.solids.map((s) => (s === left ? a.rest(usedA) : s))
  pair.b.solids = pair.b.solids.map((s) => (s === right ? b.rest(usedB) : s))
}
