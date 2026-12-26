import { Vector3 } from 'three'
import { components } from './components.ts'
import type { Joint } from './joints.ts'
import { connect } from './lathe.ts'
import type { Solid } from './pair.ts'

// The low writing table in 04 shares a material with the bench on the
// left. Give only the tabletop and its legs their own correspondence.
export function withoutTable(solid: Solid): Solid {
  if (solid.name !== 'table') return solid
  const bench = components(solid).filter((part) => solid.position[part[0] * 3] < 0)
  return { ...solid, index: new Uint16Array(bench.flat()) }
}

const sides = 16
const rim = 3 * sides
const pivot = 9
const length = 39
const leg = 33
const sockets = [4 * rim + 10 * 3, 4 * rim + 6 * 3]
type Support = { top: Float32Array; legs: Float32Array[] }

// The centre of the bottom ring on the matched prop. Its motion is
// exactly the same linear combination in 3D as a corner of the table.
function foot(prop: Float32Array, offset: number) {
  const p = new Vector3(),
    v = new Vector3()
  for (let j = 0; j < 64; j++) p.add(v.fromArray(prop, j * 40 + offset))
  return p.multiplyScalar(1 / 64)
}

// Close the underside of the prop using a shared vertex at its seat.
// The socket and the lower ring stay welded at all viewing angles.
function seat(prop: Float32Array, offset: number, top: Float32Array) {
  const result = new Float32Array(2 * 64 * 3)
  for (let j = 0; j < 64; j++) {
    const i = j * 40 + offset
    result.set(prop.subarray(i, i + 3), j * 3)
    result.set(top.subarray(pivot * rim, pivot * rim + 3), (64 + j) * 3)
  }
  return result
}

// The rim samples all four faces so that each square section can
// smoothly round into bark. The first sample lies on the upper face.
const square = Array.from({ length: sides }, (_, i) => {
  const theta = (2 * Math.PI * i) / sides
  const a = Math.cos(theta),
    b = Math.sin(theta)
  return { a, b, u: Math.sign(a) * Math.abs(a) ** 0.22, v: Math.sign(b) * Math.abs(b) ** 0.22 }
})

function timber(contact: Vector3, floor: boolean, root?: Vector3): Support {
  const top = new Float32Array(length * rim)
  const legs = [new Float32Array(leg * rim), new Float32Array(leg * rim)]
  // Axes of the measured slab in camera 04. The near edge is deeper
  // than the span behind the saucer. Camera 01 starts at the floor.
  const point = (x: number, y: number, z: number) =>
    new Vector3(
      contact.x + x + (floor ? 0 : 0.057 * z),
      contact.y + (floor ? -0.002 : 0.009 * x) + y,
      contact.z + z - (floor ? 0 : 0.057 * x),
    )
  for (let row = 0; row < length; row++) {
    const j = Math.max(1, Math.min(length - 2, row))
    const x = j <= pivot ? (0.226 * (j - pivot)) / (pivot - 1) : (0.878 * (j - pivot)) / (length - pivot - 2)
    const bevel = j === 1 || j === length - 2 ? 0.006 : 0
    const cap = j !== row
    square.forEach(({ u, v }, j) => {
      const p = cap
        ? point(x, -0.043, 0.13)
        : point(x, (u - 1) * 0.043 - bevel * u, v * (v < 0 ? 0.186 : 0.45) - bevel * v)
      p.toArray(top, row * rim + 3 * j)
    })
  }
  for (let l = 0; l < 2; l++)
    for (let i = 0; i < leg; i++) {
      const t = Math.max(0, (i - 1) / (leg - 2))
      const h = -(0.05 + (root ? Math.min(1, t * 1.65) : t) * 0.92)
      square.forEach(({ u, v }, j) => {
        const p = point(-0.126 + u * 0.036, h, (l ? 0.334 : -0.103) + v * 0.036)
        if (!i) p.fromArray(top, sockets[l])
        // Continue under the floor to the same trunk that carries the new
        // fork. Its lower rings stay rooted even halfway through the turn.
        if (root && t > 0.62) p.lerp(root, (t - 0.62) / 0.38)
        if (root && i === leg - 1) p.copy(root)
        p.toArray(legs[l], i * rim + 3 * j)
      })
    }
  return { top, legs }
}

function twig(leaf: Vector3, root: Vector3): Support {
  // The two table legs narrow towards a real vertex of the nearest
  // lower bough. The top bends up to the copper leaf's attachment.
  const top = new Float32Array(length * rim)
  const legs = [new Float32Array(leg * rim), new Float32Array(leg * rim)]
  const fork = leaf.clone().add(new Vector3(-0.074, -0.031, -0.054))
  const end = leaf.clone().add(new Vector3(0.085, 0.038, 0.008))
  const p = new Vector3()
  for (let i = 0; i < length; i++) {
    const t = i <= pivot ? i / pivot : (i - pivot) / (length - pivot - 1)
    const width = i === 0 ? 0 : 0.004 * (1 - i / (length - 1)) ** 1.8
    if (i <= pivot) p.lerpVectors(fork, leaf, t)
    else p.lerpVectors(leaf, end, t)
    p.y += 0.003 * Math.sin(Math.PI * t)
    square.forEach(({ a, b }, j) => {
      top.set([p.x, p.y + (a - 1) * width, p.z + b * width], i * rim + 3 * j)
    })
  }
  for (let l = 0; l < 2; l++) {
    const start = new Vector3().fromArray(top, sockets[l])
    const control = root.clone().lerp(start, 0.57)
    control.x -= 0.19
    control.y += 0.124
    for (let i = 0; i < leg; i++) {
      const t = i / (leg - 1),
        s = 1 - t
      p.copy(start)
        .multiplyScalar(s * s)
        .addScaledVector(control, 2 * t * s)
        .addScaledVector(root, t * t)
      const radius = (0.003 + 0.013 * t) * Math.min(1, t * leg, s * leg)
      square.forEach(({ a, b }, j) => {
        legs[l].set([p.x + a * radius, p.y, p.z + b * radius], i * rim + 3 * j)
      })
    }
  }
  return { top, legs }
}

export function support(prop: Float32Array, roots: Joint[], toGrove: boolean) {
  const end = foot(prop, 10)
  const goal = end.clone().add(new Vector3(-0.21, -0.62, -0.06))
  const root = roots.reduce((best, next) =>
    next.b.distanceToSquared(goal) < best.b.distanceToSquared(goal) ? next : best,
  )
  const a = timber(foot(prop, 0), !toGrove, toGrove ? root.a : undefined)
  const b = toGrove ? twig(end, root.b) : timber(end, false)
  return [
    connect(seat(prop, 0, a.top), seat(prop, 10, b.top), 64, 1),
    connect(a.top, b.top, sides, toGrove ? 1.125 : 1),
    ...a.legs.map((g, i) => connect(g, b.legs[i], sides, 1)),
  ]
}
