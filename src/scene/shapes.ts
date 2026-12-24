import { BufferGeometry, Group, Vector3 } from 'three'
import { clamp, mix, ramp } from '../timeline.ts'
import { attribute, model, wire, type Kind, type Surfaces } from './materials.ts'
import type { Library } from './geometry.ts'

// Retain the actual brass, paper and timber as independent objects.
// The twelve subdivided cedar rails become the edging on three swept roofs.
export function joinery(lib: Library, paint: Surfaces) {
  const parts = lib.parts.andon
  const lamp = paint.group(
    parts.filter((p) => !p.name.includes('Thin cedar lattice')),
    true,
    'JOINERY',
  )
  const rails = new Group()
  for (const part of parts.filter((p) => p.name.includes('Thin cedar lattice'))) {
    const geo = model(part)
    geo.computeBoundingBox()
    const center = geo.boundingBox!.getCenter(new Vector3())
    const alongX = Math.abs(center.z) > Math.abs(center.x)
    const tier = center.y < 0 ? 0 : center.y < 0.75 ? 1 : 2
    const side = alongX ? Math.sign(center.z) : Math.sign(center.x)
    const r = 0.791 - 0.0653 * tier
    const endpoint = new Float32Array(part.position.length)
    const data = new Float32Array((part.position.length / 3) * 4)
    for (let i = 0; i < endpoint.length / 3; i++) {
      const x = part.position[3 * i],
        y = part.position[3 * i + 1],
        z = part.position[3 * i + 2]
      const a = clamp(Math.abs(alongX ? x : z) / 0.64)
      const u = ((alongX ? x : z) * r) / 0.64
      const v = side * r + 0.78 * (alongX ? z - center.z : x - center.x)
      endpoint[3 * i] = alongX ? u : v
      endpoint[3 * i + 1] = -0.328 + tier * 0.59135 + 0.099 * a ** 3 + 0.72 * (y - center.y)
      endpoint[3 * i + 2] = alongX ? v : u
      data[i * 4] = tier * 0.5
    }
    attribute(geo, 'aData', data, 4)
    attribute(geo, 'aTarget', endpoint)
    const mesh = paint.mesh(wire(geo), 'cypress', 'TRIM')
    mesh.name = part.name
    rails.add(mesh)
  }
  return { lamp, rails }
}

// The three tiers are stored in construction order. Projecting them onto
// nested square rails gives the swept eaves room to open out of the lantern.
export function pagoda(lib: Library, paint: Surfaces) {
  const group = new Group()
  for (const part of [...lib.parts.temple, ...lib.parts.windows, ...lib.parts.spire]) {
    const geo = model(part)
    const start = new Float32Array(part.position.length)
    const phase = new Float32Array((part.position.length / 3) * 4)
    for (let i = 0; i < part.index.length; i++) {
      const j = part.index[i],
        x = part.position[3 * j],
        y = part.position[3 * j + 1],
        z = part.position[3 * j + 2]
      const tier = Math.floor((i * 3) / part.index.length)
      const r = Math.max(Math.abs(x), Math.abs(z), 0.0001)
      const rail = [-0.7576, 0.7, 0.8][tier]
      const kind = part.material
      const level =
        kind === 'tile' ? rail : kind === 'gilt' ? 0.8 : kind === 'foundation' ? -1.06 : (y - 0.1) * 0.77
      const radius = (kind === 'tile' ? 0.635 : kind === 'gilt' ? 0 : kind === 'foundation' ? 0.43 : 0.31) / r
      phase[j * 4] = kind === 'gilt' ? 1 : tier / 2
      start[3 * j] = x * radius
      start[3 * j + 1] = level
      start[3 * j + 2] = z * radius
    }
    attribute(geo, 'aTarget', start)
    attribute(geo, 'aData', phase, 4)
    const mesh = paint.mesh(wire(geo), part.material as Kind, 'EAVES')
    mesh.name = part.name
    group.add(mesh)
  }
  return group
}

const forkEnds = [
  [1.38, -0.39, -0.18],
  [1.65, 0.38, -0.78],
  [1.05, 0.55, -0.32],
  [0.65, 1.34, -0.43],
  [-0.35, 0.91, -0.25],
  [-1.2, 0.57, -0.64],
  [-1.46, -0.25, 0.08],
]

function fork(k: number, t: number) {
  const [x, y, z] = forkEnds[k]
  // Shared wood before the sinus of the blade prevents webs forming
  // between the forks before the thin leaf surface begins to unfurl.
  const toe = clamp((t * 216) / 65)
  const tip = clamp((t - 65 / 216) / (1 - 65 / 216))
  const f = Math.sin(Math.PI * tip)
  const bend = f * (0.075 * Math.sin(10 * tip + k * 1.37) + 0.019 * Math.sin(24 * tip + k))
  return new Vector3(
    mix(-0.036, 0.131, toe) + 0.05 * Math.sin(toe * Math.PI * 2) + (x - 0.131) * tip + bend,
    mix(-0.98, -0.395, toe) + (y + 0.395) * tip + 0.21 * f + 0.48 * bend,
    mix(0.38, 0.17, toe) + (z - 0.17) * tip + f * 0.149 * Math.cos(8 * tip + k),
  )
}

function vein(points: Float32Array, k: number, t: number) {
  const i = Math.min(47, Math.floor(t * 48))
  const start = (k * 49 + i) * 3
  return new Vector3().fromArray(points, start).lerp(new Vector3().fromArray(points, start + 3), 48 * t - i)
}

// At every bamboo spoke, trace a path across the shared surface from the
// original petiole to its edge. Outer tips stay on the changing silhouette.
export function flowering(lib: Library, paint: Surfaces) {
  const group = new Group()
  const source = lib.parts.blade[0]
  const sheet = model(source)
  const parameters = source.parameters!
  const collapsed = new Float32Array(source.position.length)
  const paths = Array.from({ length: 42 }, () => [0])
  for (let i = 0; i < collapsed.length / 3; ++i) {
    const t = parameters[i * 4],
      angle = parameters[i * 4 + 3]
    const k = Math.min(6, Math.floor(angle * 7 + 0.00006))
    fork(k, t).toArray(collapsed, i * 3)
    const spoke = Math.round(angle * 42)
    if (i && Math.abs(angle * 42 - spoke) < 0.001) paths[spoke % 42].push(i)
  }
  attribute(sheet, 'aAxis', collapsed)
  const blade = paint.mesh(wire(sheet), 'leaf', 'BLADE')
  blade.name = 'Acer · Washi'
  group.add(blade)
  const bamboo = lib.parts.ribs[0]
  const ribs = model(bamboo)
  const curve = new Float32Array(bamboo.position.length)
  const before = new Float32Array(curve.length)
  const uv = new Float32Array((curve.length / 3) * 4)
  const spine = new Float32Array(curve.length)
  for (let i = 0; i < curve.length / 3; i += 7) {
    const spoke = (Math.floor(i / 112) + 42 - 7) % 42
    const k = Math.floor(spoke / 6)
    const ring = Math.floor((i % 112) / 7)
    const t = clamp(ring < 12 ? ring / 11 : [1, 1, 0, 0.35][ring - 12])
    const main = spoke % 6 === 3 && ring < 12
    const path = paths[spoke]
    let next = 1
    while (next < path.length - 1 && parameters[4 * path[next] + 2] < t) ++next
    const l = path[next - 1],
      r = path[next]
    const a = parameters[4 * l + 2],
      b = parameters[4 * r + 2]
    const step = clamp((t - a) / (b - a))
    const axis = main
      ? vein(lib.tables.veins, k, t)
      : new Vector3()
          .fromArray(source.position, 3 * l)
          .lerp(new Vector3().fromArray(source.position, 3 * r), step)
    const center = new Vector3()
    for (let j = 0; j < 7; j++) center.add(new Vector3().fromArray(bamboo.position, (i + j) * 3))
    center.divideScalar(7)
    const root = fork(k, t)
    if (main) axis.z += 0.005
    for (let j = i; j < i + 7; j++) {
      axis.toArray(curve, j * 3)
      root.toArray(before, j * 3)
      center.toArray(spine, j * 3)
      uv[4 * j] = t
      uv[4 * j + 1] = main ? 1 : 0
      uv[4 * j + 2] = spoke / 42
    }
  }
  attribute(ribs, 'aTarget', curve)
  attribute(ribs, 'aAxis', before)
  attribute(ribs, 'aData', uv, 4)
  attribute(ribs, 'aSpine', spine)
  const reed = paint.mesh(wire(ribs), 'ribs', 'RIBS')
  reed.name = 'Bamboo · Seven fans'
  group.add(reed)
  const dew = new Group()
  for (const part of lib.parts.dew) {
    const geometry = model(part).clone()
    geometry.computeBoundingBox()
    const center = geometry.boundingBox!.getCenter(new Vector3())
    geometry.translate(-center.x, -center.y, -center.z)
    const drop = paint.mesh(wire(geometry), 'water')
    drop.name = part.name
    drop.position.copy(center)
    dew.add(drop)
  }
  const shaft = paint.group([...lib.parts.shaft, ...lib.parts.cord], true)
  const crown = new Group()
  crown.add(shaft)
  shaft.position.z = -0.506
  crown.position.z = 0.506
  group.add(dew, crown)
  return { group, blade, dew, crown }
}

// A tapered moving shoot links the near branch to the petiole. Its bark
// narrows and curls into the stem as the camera moves to the leaf.
export function shoot(paint: Surfaces) {
  const vertices: number[] = [],
    targets: number[] = [],
    index: number[] = []
  const sides = 10
  for (let j = 0; j <= 36; j++) {
    const t = j / 36
    const kink = ramp(0, 1, t) * Math.sin(14 * t) * 0.063
    for (let i = 0; i < sides; i++) {
      const theta = (Math.PI * 2 * i) / sides
      const r1 = 0.055 + 0.147 * t,
        r2 = 0.012 * (1 - 0.49 * t)
      vertices.push(
        -0.036 + t * 1.74 + r1 * Math.cos(theta) + kink,
        -0.98 - t * 1.14 + 0.12 * Math.sin(8 * t),
        0.38 + r1 * Math.sin(theta) + t * 0.75,
      )
      targets.push(
        -0.036 + 0.21 * t + r2 * Math.cos(theta) - 0.37 * Math.sin(t * 1.75),
        -0.98 - 0.99 * t - 0.095 * Math.sin(t * 5),
        0.38 + r2 * Math.sin(theta) + 0.16 * t,
      )
      if (j > 0) {
        const a = j * sides + i,
          b = j * sides + ((i + 1) % sides)
        index.push(a, b, a - sides, b, b - sides, a - sides)
      }
    }
  }
  const geometry = new BufferGeometry()
  attribute(geometry, 'position', new Float32Array(vertices))
  attribute(geometry, 'aTarget', new Float32Array(targets))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return paint.mesh(wire(geometry), 'limb', 'WOOD')
}
