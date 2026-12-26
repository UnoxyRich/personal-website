import type { Solid } from './pair.ts'

type Point = [number, number, number]
type Piece = { lo: Point; hi: Point; faces: number[] }
const bank = 0.002
function pieces({ position: p, index: f }: Solid) {
  // Components correspond to individual beams, posts, joists and trim
  // in the original veranda. Splitting them prevents a cloth across gaps.
  const root = Uint32Array.from({ length: p.length / 3 }, (_, i) => i)
  function get(i: number): number {
    while (root[i] !== i) {
      root[i] = root[root[i]]
      i = root[i]
    }
    return i
  }
  for (let i = 0; i < f.length; i += 3) {
    const start = get(f[i])
    root[get(f[i + 1])] = start
    root[get(f[i + 2])] = start
  }
  const parts = new Map<number, Piece>()
  for (const n of f) {
    const i = get(n)
    let item = parts.get(i)
    if (!item) {
      item = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], faces: [] }
      parts.set(i, item)
    }
    item.faces.push(n)
    for (let j = 0; j < 3; j++) {
      const v = p[3 * n + j] - (j === 1 ? bank * p[3 * n] : 0)
      item.lo[j] = Math.min(item.lo[j], v)
      item.hi[j] = Math.max(item.hi[j], v)
    }
  }
  return Array.from(parts.values())
}

function clip(p: Point[], cut: number, left: boolean) {
  const result: Point[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length]
    const inside = left ? a[0] <= cut : a[0] >= cut
    if (inside) result.push(a)
    if ((a[0] < cut && cut < b[0]) || (a[0] > cut && cut > b[0])) {
      const t = (cut - a[0]) / (b[0] - a[0])
      result.push([cut, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])])
    }
  }
  return result
}

function cutBeam(
  veranda: Solid,
  { faces }: Piece,
  spacing: number,
  patch: (a: Point, b: Point, c: Point) => void,
) {
  const v = veranda.position
  const point = (i: number): Point => [v[3 * i], v[3 * i + 1], v[3 * i + 2]]
  for (let j = 0; j < faces.length; j += 3) {
    const a = point(faces[j]),
      b = point(faces[j + 1]),
      c = point(faces[j + 2])
    const min = Math.min(a[0], b[0], c[0]),
      max = Math.max(a[0], b[0], c[0])
    if (max - min < 0.25) {
      patch(a, b, c)
      continue
    }
    for (let i = Math.floor(min / spacing); i * spacing < max; i++) {
      const row = clip(clip([a, b, c], i * spacing, false), (i + 1) * spacing, true)
      for (let k = 1; k + 1 < row.length; k++) patch(row[0], row[k], row[k + 1])
    }
  }
}

// Form the handrail from the near water plane. Its top faces tile the
// reflection at one end. The tenons and posts unfold from lines in that
// plane. At the other end each triangle lies on a real 07.blend face.
export function railing(veranda: Solid, water: Solid) {
  const rest: number[] = []
  const groups = pieces(veranda)
  const bars = groups.filter(
    ({ hi, lo }) => hi[0] - lo[0] > 8 && lo[1] > -1.46 && hi[1] < -0.34 && hi[1] - lo[1] > 0.039,
  )
  bars.sort((a, b) => b.hi[1] - a.hi[1])
  const coords: number[] = []
  const origin = water.position
  const mid = (origin[0] + origin[3]) * 0.5
  const half = (origin[3] - origin[0]) * 0.5
  const far = 4.78 - origin[2]
  const near = Math.max(0.431, 4.78 - origin[8])
  for (const group of groups) {
    const { lo, hi, faces } = group
    if (hi[1] > 0.5) {
      rest.push(...faces)
      continue
    }
    if (lo[2] > -8.8 || hi[0] < -3.85 || lo[0] > 3.85) continue
    if (hi[2] > -4) continue
    const bar = bars.indexOf(group)
    const post = hi[0] - lo[0] < 0.6
    function table([x, y]: Point) {
      const level = y - bank * x
      let s
      if (bar !== -1) {
        s = (bar + (hi[1] - level) / (hi[1] - lo[1])) / bars.length
      } else if (level > -1.46) {
        s = Math.max(0, Math.min(1, (-0.455 - level) / 0.994))
      } else {
        s = 1
      }
      // Distribute the cuts in perspective along the real table, never
      // outside its near and far edges. Each bar keeps all its bevels.
      const range = 1 / ((1 - s) / far + s / near)
      const u = Math.max(-1, Math.min(1, (post ? (lo[0] + hi[0]) * 0.5 : x) / 4.378))
      coords.push(mid + half * (u + 0.397 * (1 - u * u)) * Math.min(1, range / 1.67), origin[1], 4.78 - range)
    }
    function patch(a: Point, b: Point, c: Point) {
      table(a)
      table(b)
      table(c)
      coords.push(6, ...a, ...b, ...c, 6)
    }
    cutBeam(veranda, group, bar === -1 ? 0.18 : 0.099, patch)
  }
  return { facets: new Float32Array(coords), eaves: { ...veranda, index: new Uint16Array(rest) } }
}

// Keep the lattice and paper of each sliding screen attached. Their
// millwork contracts into the two uprights supporting the veranda eaves.
export function screens(door: Solid, veranda: Solid) {
  const remaining: number[] = []
  const weld: number[] = []
  const posts = pieces(veranda).filter(({ lo, hi }) => hi[1] - lo[1] > 2 && hi[2] - lo[2] < 0.3)
  if (posts.length < 2) throw Error('Missing veranda posts')
  posts.sort((a, b) => a.lo[0] - b.lo[0])
  const p = door.position
  const center = -0.794
  const groups = pieces(door)
  for (const { lo, hi, faces } of groups) {
    if (hi[1] < -0.48 || lo[2] > 4.74) continue
    if (lo[2] < 0.55 || hi[2] > 1.4 || (lo[0] < center && hi[0] > center)) {
      remaining.push(...faces)
      continue
    }
    const sign = lo[0] > center ? 1 : -1
    const post = posts[sign < 0 ? 0 : posts.length - 1]
    const front = (post.hi[2] + post.lo[2]) * 0.5
    const pivot = (post.hi[0] + post.lo[0]) * 0.5
    const scale = (post.hi[0] - post.lo[0]) / 0.985
    for (let i = 0; i < faces.length; i += 3) {
      for (let j = i; j < i + 3; j++) {
        const k = 3 * faces[j]
        weld.push(p[k], p[k + 1], p[k + 2])
      }
      weld.push(7)
      for (let j = i; j < i + 3; j++) {
        const k = 3 * faces[j]
        const x = pivot + (p[k] - center - sign * 1.402) * scale
        const y = post.lo[1] + ((post.hi[1] - post.lo[1]) * (p[k + 1] + 0.91)) / 1.61
        const z = front + (p[k + 2] - 1.11) * scale
        weld.push(x, y + bank * x, z)
      }
      weld.push(7)
    }
  }
  return { rear: { ...door, index: new Uint16Array(remaining) }, facets: new Float32Array(weld) }
}

// These two views show the same balustrade in different Blender files.
// Join rails in height order and uprights along the rail. The original
// bevels stay attached and holes stay open throughout the rotation.
export function balustrade(veranda: Solid, rail: Solid) {
  function members(s: Solid) {
    const rest: number[] = []
    const beams: Piece[] = [],
      posts: Piece[] = []
    for (const p of pieces(s)) {
      const { lo, hi } = p
      if (lo[2] < -9.72 && hi[2] - lo[2] < 0.199 && hi[1] < -0.35 && hi[0] - lo[0] > 8) beams.push(p)
      else if (
        Math.abs(lo[0]) < 3 &&
        lo[2] < -9.72 &&
        hi[2] - lo[2] < 0.15 &&
        hi[1] - lo[1] > 0.9 &&
        hi[1] - lo[1] < 1.01
      )
        posts.push(p)
      else rest.push(...p.faces)
    }
    beams.sort((a, b) => a.lo[1] - b.lo[1])
    posts.sort((a, b) => a.lo[0] - b.lo[0])
    return { rear: { ...s, index: new Uint16Array(rest) }, members: [...beams, ...posts] }
  }
  const a = members(veranda),
    b = members(rail)
  if (!a.members.length || a.members.length !== b.members.length)
    throw Error('Mismatched veranda joinery ' + a.members.length + '/' + b.members.length)
  const paired: number[] = []
  a.members.forEach((piece, i) => {
    const target = b.members[i]
    const map = (x: number, d: number) =>
      target.lo[d] + ((x - piece.lo[d]) / (piece.hi[d] - piece.lo[d])) * (target.hi[d] - target.lo[d])
    function other([x, y, z]: Point): Point {
      const u = map(x, 0)
      return [u, map(y - bank * x, 1) + bank * u, map(z, 2)]
    }
    cutBeam(veranda, piece, 0.118, (a, b, c) => {
      paired.push(...a, ...b, ...c, 8, ...other(a), ...other(b), ...other(c), 8)
    })
  })
  return { a: a.rear, b: b.rear, facets: new Float32Array(paired) }
}
