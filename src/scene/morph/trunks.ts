import { Vector3 } from 'three'
import type { Pair, Pose, Solid } from './pair.ts'
import { components } from './components.ts'
import { connect } from './lathe.ts'
import { joint, span, type Joint } from './joints.ts'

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
  return { verts, projected, main, camera }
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

const sides = 16
const rows = 53
const base = 9
const tip = 5
const stride = sides * 3
export const limbFaces = (base + rows + tip - 1) * sides * 2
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
  // Smooth the small changes in radius caused by irregular remeshing
  // while retaining the sweep and section of the original branch.
  const smooth = out.slice()
  for (let i = stride; i < out.length - stride; i++)
    smooth[i] = 0.25 * (out[i - stride] + 2 * out[i] + out[i + stride])
  return smooth
}

function center(points: Float32Array, row: number) {
  const sum = new Vector3(),
    v = new Vector3()
  for (let k = 0; k < stride; k += 3) sum.add(v.fromArray(points, row * stride + k))
  return sum.multiplyScalar(1 / sides)
}

// A closed end cap collapses the geodesic section to a point. A rooted
// limb continues below the authored crop. Carry its first complete ring
// back to the base so that the extension has the same width and seam.
function uncap(shape: Float32Array) {
  const delta = new Vector3()
  const width = (i: number) => {
    const c = center(shape, i)
    let r = 0
    for (let j = 0; j < stride; j += 3) r += delta.fromArray(shape, i * stride + j).distanceToSquared(c)
    return r
  }
  let row = 0,
    radius = width(0)
  for (let i = 1; i <= 8; i++) {
    const r = width(i)
    if (r > radius) {
      radius = r
      row = i
    }
  }
  if (!row || width(0) > 0.55 * radius) return
  const ref = center(shape, row)
  for (let i = 0; i < row; i++) {
    const base = center(shape, i)
    const amount = Math.min(1, (2 * (row - i)) / row)
    const p = new Vector3()
    for (let j = 0; j < stride; j += 3) {
      const k = i * stride + j
      delta
        .fromArray(shape, row * stride + j)
        .sub(ref)
        .add(base)
      p.fromArray(shape, k).lerp(delta, amount).toArray(shape, k)
    }
  }
}

type Stem = { limb: Limb; shape: Float32Array; foot: number; rooted: boolean }
function stems(scan: Scan, forest: boolean) {
  const m = scan.camera.clip
  const list: Stem[] = []
  for (const limb of scan.main.slice(0, 11)) {
    const shape = tube(scan, limb)
    if (!shape) continue
    const { x, y, z } = center(shape, 0)
    const d = m[3] * x + m[7] * y + m[11] * z + m[15]
    const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
    const v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
    // The distant trees in Nightfall stop at the bank in the source
    // file. Their feet are still part of the forest floor. A bough
    // entering from beyond a side of the frame has an off-camera root.
    const rooted = v < -0.9 || Math.abs(u) > 1.02 || (forest && limb.area > 0.039)
    list.push({ limb, shape, foot: 0.4 * u + 0.6 * limb.x, rooted })
  }
  if (list.length && !list.some((s) => s.rooted)) list[0].rooted = true
  for (const s of list) if (s.rooted) uncap(s.shape)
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

// Follow a lower stem beyond the source framing, or grow a fork from an
// existing vertex of the parent. The first ring of a fork is welded at that
// exact vertex. The other end narrows along the measured tangent.
function extend(shape: Float32Array, camera: Pose, parent?: Vector3) {
  const out = new Float32Array(stride * (base + rows + tip))
  out.set(shape, base * stride)
  const bottom = center(shape, 0),
    top = center(shape, rows - 1)
  const { x, z } = bottom,
    m = camera.clip
  const floor = -(m[1] * x + m[9] * z + m[13] + 1.58 * (m[3] * x + m[11] * z + m[15])) / (m[5] + 1.58 * m[7])
  const origin = parent ?? new Vector3(x, Math.min(bottom.y, floor), z)
  const tangent = bottom.clone().sub(center(shape, 4))
  const length = bottom.distanceTo(origin)
  const control = bottom.clone().addScaledVector(tangent.normalize(), 0.34 * length)
  if (!parent) control.lerp(origin, 0.21)
  if (!parent) origin.addScaledVector(tangent, 0.19 * length)
  const end = top
    .clone()
    .sub(center(shape, rows - 4))
    .multiplyScalar(0.68)
  const p = new Vector3(),
    v = new Vector3()
  for (let row = 0; row < base; row++) {
    const t = row / base
    p.copy(origin)
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(control, 2 * t * (1 - t))
      .addScaledVector(bottom, t * t)
    const scale = parent ? Math.min(1, t * 3.3) : 1 + 0.37 * (1 - t)
    for (let j = 0; j < stride; j += 3) {
      v.fromArray(shape, j)
        .sub(bottom)
        .multiplyScalar(scale)
        .add(p)
        .toArray(out, row * stride + j)
    }
  }
  // A cropped base and the measured limb need a common tangent. Fair
  // the intervening rings while leaving the root and the crown in place.
  const seam = (base + 9) * stride
  const previous = new Float32Array(seam + stride)
  for (let pass = 0; pass < 15; pass++) {
    previous.set(out.subarray(0, seam + stride))
    for (let i = stride; i < seam; i++)
      out[i] = 0.25 * (previous[i - stride] + previous[i + stride]) + 0.5 * previous[i]
  }
  // A cut crown can enter the camera during the rotation even when it
  // began outside the crop. Let the last rings narrow smoothly into it.
  for (let i = 1; i <= 8; i++) {
    const c = center(shape, rows - i)
    const k = (base + rows - i) * stride
    const weight = 1 - 0.82 * (1 - i / 9) ** 2
    for (let j = 0; j < stride; j += 3)
      v.fromArray(out, k + j)
        .sub(c)
        .multiplyScalar(weight)
        .add(c)
        .toArray(out, k + j)
  }
  for (let row = 1; row <= tip; row++) {
    const t = row / tip
    p.copy(top).addScaledVector(end, t)
    for (let j = 0; j < stride; j += 3)
      v.fromArray(shape, (rows - 1) * stride + j)
        .sub(top)
        .multiplyScalar(0.352 * (1 - t))
        .add(p)
        .toArray(out, (base + rows - 1 + row) * stride + j)
  }
  return out
}

// A branch can point in quite different directions in successive cameras.
// Register the seams before joining sections to avoid pinching the tube.
function align(a: Float32Array, b: Float32Array) {
  const cost = new Float64Array(sides)
  const x = new Vector3(),
    y = new Vector3()
  for (let row = base; row < base + rows; row += 4) {
    const ca = center(a, row),
      cb = center(b, row)
    for (let i = 0; i < sides; i += 4) {
      x.fromArray(a, row * stride + i * 3).sub(ca)
      for (let j = 0; j < sides; j++) {
        y.fromArray(b, row * stride + 3 * ((i + j) % sides)).sub(cb)
        cost[j] += x.dot(y)
      }
    }
  }
  const shift = 3 * cost.indexOf(Math.max(...cost))
  if (!shift) return b
  const out = new Float32Array(b.length)
  for (let i = 0; i < b.length; i += stride)
    for (let j = 0; j < stride; j++) out[i + j] = b[i + ((j + shift) % stride)]
  return out
}

export function trunks(pair: Pair, detail: Float32Array[]) {
  const find = (solids: Solid[]) => solids.find((s) => s.name === 'bark' || s.name === 'boughs')!
  const first = stems(survey(find(pair.a.solids), pair.start), pair.a.id === '09')
  const last = stems(survey(find(pair.b.solids), pair.end), pair.b.id === '09')
  const joints: Joint[] = []
  const roots: Joint[] = []
  function grow(l: Float32Array, r: Float32Array, rooted: boolean) {
    let parent: Joint | undefined
    if (!rooted && joints.length) {
      const foot = joint(pair, center(l, 0), center(r, 0))
      let best = Infinity
      for (const contact of joints) {
        const d = span(foot.key, contact.key)
        if (d < best) {
          best = d
          parent = contact
        }
      }
    }
    const a = extend(l, pair.start, parent?.a)
    const b = align(a, extend(r, pair.end, parent?.b))
    detail.push(connect(a, b, sides, 3))
    if (rooted) roots.push(joint(pair, new Vector3().fromArray(a), new Vector3().fromArray(b)))
    // Retain physical bark vertices rather than a second drifting skeleton.
    for (let row = base; row < base + rows; row += 3) {
      for (let side = 0; side < sides; side += sides / 2) {
        const i = row * stride + side * 3
        joints.push(joint(pair, new Vector3().fromArray(a, i), new Vector3().fromArray(b, i)))
      }
    }
  }
  function join(l: Stem[], r: Stem[], rooted: boolean) {
    if (!l.length || !r.length) return
    const n = Math.max(l.length, r.length)
    function next(stems: Stem[], other: Stem[], i: number) {
      const k = Math.floor((i * stems.length) / n)
      const first = Math.ceil((k * n) / stems.length)
      const last = Math.ceil(((k + 1) * n) / stems.length) - 1
      // Keep the most substantial member of the group paired with a
      // similar trunk, even when several smaller branches grow beside it.
      let trunk = first,
        score = Infinity
      if (first !== last)
        for (let j = first; j <= last; j++) {
          const size = Math.abs(Math.log(stems[k].limb.area / other[j].limb.area))
          const value = 0.66 * size + Math.abs(stems[k].foot - other[j].foot)
          if (value < score) {
            trunk = j
            score = value
          }
        }
      return i === trunk ? stems[k].shape : axis(stems[k])
    }
    for (let i = 0; i < n; i++) grow(next(l, r, i), next(r, l, i), rooted)
  }
  join(
    first.filter((s) => s.rooted),
    last.filter((s) => s.rooted),
    true,
  )
  join(
    first.filter((s) => !s.rooted),
    last.filter((s) => !s.rooted),
    false,
  )
  return { joints, roots }
}
