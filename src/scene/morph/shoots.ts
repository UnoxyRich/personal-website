import { Vector3 } from 'three'
import { connect } from './lathe.ts'
import { bearing, type Joint } from './joints.ts'
import type { Pair } from './pair.ts'

// Connect the exported leaf stems to the paired bark. Use one rooted
// minimum spanning forest for both poses. A short branch in only one
// garden must not become a long strand across the other garden.
//
// The spatial sort in foliage.ts keeps neighbouring rosettes together.
// Work on their representatives first, then grow the local shoots. This
// bounds the cost for tens of thousands of leaves per side.
export function shoots(
  pair: Pair,
  leaves: Float32Array,
  bark: Joint[],
  patches: number[],
  detail: Float32Array[],
) {
  const n = leaves.length / 20
  if (!bark.length || !n) throw Error('Missing canopy anchors')
  const key = new Float32Array((n + bark.length) * 6)
  for (let i = 0; i < n; i++) {
    const k = i * 20
    bearing(pair, pair.start, leaves[k], leaves[k + 1], leaves[k + 2], key, 6 * i)
    bearing(pair, pair.end, leaves[k + 10], leaves[k + 11], leaves[k + 12], key, 6 * i + 3)
  }
  for (let j = 0; j < bark.length; j++) key.set(bark[j].key, 6 * (n + j))
  function distance(i: number, j: number) {
    const a = 6 * i,
      b = 6 * j
    const x = key[a] - key[b],
      y = key[a + 1] - key[b + 1],
      z = key[a + 2] - key[b + 2]
    const u = key[a + 3] - key[b + 3],
      v = key[a + 4] - key[b + 4],
      w = key[a + 5] - key[b + 5]
    return x * x + y * y + z * z + u * u + v * v + w * w
  }
  const parent = new Uint32Array(n)
  const cost = new Float32Array(n)
  const order = new Uint32Array(n)
  let at = 0
  function offer(i: number, j: number) {
    const d = distance(i, j)
    if (d < cost[i]) {
      cost[i] = d
      parent[i] = j
    }
  }
  // A shoot can only join an existing stem. This also gives the
  // topological order for the thickness pass, from each tip to its roots.
  function grow(ids: Uint32Array, count: number) {
    while (count) {
      let pick = 0
      for (let j = 1; j < count; j++) if (cost[ids[j]] < cost[ids[pick]]) pick = j
      const next = ids[pick]
      order[at++] = next
      ids[pick] = ids[--count]
      for (let j = 0; j < count; j++) offer(ids[j], next)
    }
  }
  const leaders = new Uint32Array(patches.length - 1)
  const mean = new Float64Array(6)
  for (let k = 0; k < leaders.length; k++) {
    const start = patches[k],
      end = patches[k + 1]
    mean.fill(0)
    for (let i = start; i < end; i++) for (let d = 0; d < 6; d++) mean[d] += key[6 * i + d]
    let best = Infinity
    for (let i = start; i < end; i++) {
      let score = 0
      for (let d = 0; d < 6; d++) score += (key[6 * i + d] - mean[d] / (end - start)) ** 2
      if (score < best) {
        best = score
        leaders[k] = i
      }
    }
    const bud = leaders[k]
    cost[bud] = Infinity
    for (let j = n; j < n + bark.length; j++) offer(bud, j)
  }
  grow(leaders.slice(), leaders.length)
  const ids = new Uint32Array(96)
  for (let k = 0; k < leaders.length; k++) {
    const start = patches[k],
      end = patches[k + 1]
    let count = 0
    for (let i = start; i < end; i++) {
      if (i === leaders[k]) continue
      cost[i] = Infinity
      offer(i, leaders[k])
      ids[count++] = i
    }
    grow(ids, count)
  }
  // Keep a fixed joint on the real stem, including the end where new
  // blades grow from a zero-size tip. Branches taper as they divide.
  const links = new Float32Array(8 * n)
  const mass = new Float32Array(2 * n)
  for (let i = 0; i < n; i++)
    for (let s = 0; s < 2; s++) {
      const k = i * 20 + s * 10 + 3
      mass[2 * i + s] = leaves[k] || leaves[k + 1] || leaves[k + 2] ? 1 : 0
    }
  for (let k = n - 1; k >= 0; k--) {
    const i = order[k],
      p = parent[i]
    for (let s = 0; s < 2; s++) {
      const m = mass[2 * i + s],
        o = i * 8 + s * 4
      if (p >= n) {
        const anchor = bark[p - n]
        ;(s ? anchor.b : anchor.a).toArray(links, o)
      } else {
        const j = p * 20 + s * 10
        links[o] = leaves[j]
        links[o + 1] = leaves[j + 1]
        links[o + 2] = leaves[j + 2]
        mass[2 * p + s] += m
      }
      // Radius is a fraction of a camera span, converted to world units
      // at the actual depth of the segment in the vertex shader.
      links[o + 3] = Math.min(0.0033, 0.00024 * Math.pow(Math.max(1, m), 0.326))
    }
  }
  const stem = (i: number, s: number) =>
    i < n ? new Vector3().fromArray(leaves, 20 * i + s * 10) : s ? bark[i - n].b : bark[i - n].a
  for (let i = 0; i < n; i++) {
    const p = parent[i]
    if (cost[i] < 0.00072) continue
    // A long connection is a curved woody branch. The small petiole
    // template is reserved for short spans inside the same rosette.
    const rows = cost[i] > 0.02 ? 9 : cost[i] > 0.004 ? 6 : 4
    const branch = (s: number) => {
      const at = 8 * i + s * 4
      const radius = links[at + 3]
      links[at + 3] = -radius
      const end = stem(i, s),
        start = stem(p, s)
      const prev = p < n ? stem(parent[p], s) : undefined
      return extension(start, end, prev, s ? pair.end : pair.start, radius, rows)
    }
    detail.push(connect(branch(0), branch(1), 4, 9))
  }
  return links
}

// Cubic sweep. Continue in the direction of the parent before turning
// towards the bud. Grow a little above the chord, then descend at the tip.
function extension(
  start: Vector3,
  end: Vector3,
  previous: Vector3 | undefined,
  pose: Pair['start'],
  width: number,
  rows: number,
) {
  const count = 4
  const result = new Float32Array(3 * count * (rows + 1))
  const delta = new Vector3().subVectors(end, start)
  const length = delta.length()
  const lift = new Vector3(0, length * 0.16, 0)
  const c1 = start.clone().lerp(end, 0.27).add(lift)
  if (previous) c1.addScaledVector(new Vector3().subVectors(start, previous).normalize(), length * 0.19)
  const c2 = start.clone().lerp(end, 0.71).addScaledVector(lift, 0.52)
  const m = pose.clip
  const center = new Vector3(),
    v = new Vector3()
  const x = new Vector3().crossVectors(delta, new Vector3(0, 0, 1)).normalize()
  if (x.lengthSq() < 1e-10) x.set(1, 0, 0)
  const z = new Vector3().crossVectors(x, delta).normalize()
  const radial = [x, z, x.clone().negate(), z.clone().negate()]
  for (let i = 0; i <= rows; i++) {
    const t = i / rows,
      q = 1 - t
    center
      .copy(start)
      .multiplyScalar(q * q * q)
      .addScaledVector(c1, 3 * t * q * q)
      .addScaledVector(c2, 3 * t * t * q)
      .addScaledVector(end, t * t * t)
    const d = m[3] * center.x + m[7] * center.y + m[11] * center.z + m[15]
    const radius =
      i === 0 || i === rows ? 0 : Math.min(length * 0.07, ((width * 2 * d) / (m[0] || 1)) * (1.24 - 0.56 * t))
    for (let j = 0; j < count; j++)
      v.copy(center)
        .addScaledVector(radial[j], radius)
        .toArray(result, 3 * (count * i + j))
  }
  return result
}
