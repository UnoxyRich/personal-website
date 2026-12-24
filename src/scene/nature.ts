import {
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Object3D,
  Vector3,
  CatmullRomCurve3,
  TubeGeometry,
} from 'three'
import { clamp } from '../timeline.ts'
import { attribute, model, wire, type Surfaces } from './materials.ts'
import type { Library } from './geometry.ts'

export function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function geometry(coords: number[], indices: number[]) {
  const mesh = attribute(new BufferGeometry(), 'position', new Float32Array(coords))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

function grove(lib: Library, paint: Surfaces, key: string, small: boolean) {
  const terrain = new Group()
  const data = lib.tables['trees' + key]
  const lots: Matrix4[][] = lib.parts.sapling.map(() => [])
  const rng = randomStream(121)
  for (let i = 0; i < data.length; i += 13) {
    const x = data[i + 4],
      y = data[i + 8],
      z = data[i + 12]
    if (key === '09' && Math.abs(x) < 0.95 && z < 1.27 && z > -0.91) continue
    if (key === '09' && (Math.abs(x) > 5.8 || y < -3.47 || z > 3.8)) continue
    if (key === '10' && (Math.abs(x) > 11 || z < -18)) continue
    if (small && rng() < (key === '10' ? 0.72 : 0.46)) continue
    const j = Math.round(data[i])
    const m = new Matrix4().set(
      data[i + 1],
      data[i + 2],
      data[i + 3],
      x,
      data[i + 5],
      data[i + 6],
      data[i + 7],
      y,
      data[i + 9],
      data[i + 10],
      data[i + 11],
      z,
      0,
      0,
      0,
      1,
    )
    if (key === '09' && Math.abs(x) < 1.2 && z > 0) m.scale(new Vector3(0.82, 0.65, 0.83))
    if (small) m.scale(new Vector3(1.38, 1, 1.38))
    lots[j].push(m)
  }
  // Drop the off-camera extension of the original telephoto slope.
  const floor = lib.parts['slope' + key][0]
  if (key === '09') {
    const faces: number[] = []
    for (let i = 0; i < floor.index.length; i += 3) {
      const j = 3 * floor.index[i]
      if (floor.position[j] < -4.2 || floor.position[j + 2] > 3.2) continue
      faces.push(floor.index[i], floor.index[i + 1], floor.index[i + 2])
    }
    terrain.add(paint.mesh(model({ ...floor, index: Uint16Array.from(faces) }), 'ridge'))
  } else terrain.add(paint.group([floor]))
  lib.parts.sapling.forEach((tree, j) => {
    const trees = lots[j]
    if (!trees.length) return
    const mesh = new InstancedMesh(model(tree), paint.material('pine'), trees.length)
    mesh.name = tree.name
    trees.forEach((m, i) => mesh.setMatrixAt(i, m))
    terrain.add(mesh)
  })
  return terrain
}

export function forest(lib: Library, paint: Surfaces, small: boolean) {
  // The two nearer slopes and their planting are from Koyo. Extend the
  // horizon beyond the original telephoto framing with distant ridgelines.
  const valley = grove(lib, paint, '09', small)
  const hill = grove(lib, paint, '10', small)
  const distant = new Group()
  const rng = randomStream(7481)
  const coords: number[] = [],
    idx: number[] = []
  for (let k = 0; k < 5; k++) {
    const span = 52
    const sample = small ? 260 : 520
    const start = coords.length / 3
    for (let i = 0; i <= sample; i++) {
      const x = span * ((i / sample) * 2 - 1)
      const a = k * 6.7 + x * 0.26
      const y =
        -2.35 +
        k * 1.57 +
        Math.cos(a) * 1.3 +
        0.55 * Math.sin(a * 3.7) +
        0.25 * Math.sin(a * 8.9) +
        rng() * 0.21
      const z = -16 - k * 7.3
      coords.push(x, -12, z + 7, x, y, z)
      if (i > 0) {
        const c = start + i * 2
        idx.push(c - 2, c, c + 1, c + 1, c - 1, c - 2)
      }
    }
  }
  distant.add(paint.mesh(geometry(coords, idx), 'ridge'))
  return { valley, hill, distant }
}

export function mapleTree(lib: Library, paint: Surfaces, small: boolean) {
  const tree = new Group()
  tree.add(paint.group(lib.parts.bough, true), paint.group(lib.parts.twigs))
  const species: Matrix4[][] = lib.parts.canopy.map(() => [])
  const rows = lib.tables.maples
  const rng = randomStream(707)
  const step = small ? 3 : 2
  for (let i = 0; i < rows.length; i += 13 * step) {
    const j = Math.round(rows[i])
    const m = new Matrix4().set(
      rows[i + 1],
      rows[i + 2],
      rows[i + 3],
      rows[i + 4],
      rows[i + 5],
      rows[i + 6],
      rows[i + 7],
      rows[i + 8],
      rows[i + 9],
      rows[i + 10],
      rows[i + 11],
      rows[i + 12],
      0,
      0,
      0,
      1,
    )
    const f = 1.16 + 0.65 * rng()
    m.scale(new Vector3(f, f, f))
    species[j].push(m)
  }
  lib.parts.canopy.forEach((part, j) => {
    const data = species[j]
    if (!data.length) return
    const mesh = new InstancedMesh(wire(model(part)), paint.material('foliage'), data.length)
    mesh.name = 'Acer palmatum · ' + part.name
    data.forEach((m, i) => mesh.setMatrixAt(i, m))
    tree.add(mesh)
  })
  return tree
}

// Koyo 02 contains four independent sprays. Preserve their full transforms,
// including the curl and non-uniform scale of every leaf on its petiole.
export function mapleSprays(lib: Library, paint: Surfaces, small: boolean) {
  const models = lib.parts.acer.map(model)
  return (key: string) => {
    const spray = paint.batch(lib.parts[key])
    spray.name = 'Acer · ' + key
    const lots: Matrix4[][] = models.map(() => [])
    const transforms = lib.tables[key]
    for (let i = 0; i < transforms.length; i += 13) {
      if (small && key === 'midCrown' && i % 3 === 0) continue
      const m = new Matrix4().set(
        transforms[i + 1],
        transforms[i + 2],
        transforms[i + 3],
        transforms[i + 4],
        transforms[i + 5],
        transforms[i + 6],
        transforms[i + 7],
        transforms[i + 8],
        transforms[i + 9],
        transforms[i + 10],
        transforms[i + 11],
        transforms[i + 12],
        0,
        0,
        0,
        1,
      )
      lots[Math.round(transforms[i])].push(m)
    }
    lots.forEach((instances, i) => {
      if (!instances.length) return
      const mesh = new InstancedMesh(models[i], paint.material('acer'), instances.length)
      instances.forEach((m, j) => mesh.setMatrixAt(j, m))
      spray.add(mesh)
    })
    return spray
  }
}

export function fallenLeaves(lib: Library, paint: Surfaces, number: number, bed: 'cedar' | 'garden') {
  const rng = randomStream(bed === 'cedar' ? 767 : 551)
  const mesh = new InstancedMesh(wire(model(lib.parts.canopy[6])), paint.material('petal'), number)
  const dummy = new Object3D()
  for (let i = 0; i < number; i++) {
    let x = (rng() - 0.5) * 7,
      z = (rng() - 0.5) * 4.2
    if (i % 3 === 0) {
      x = 0.98 + rng() * 0.94
      z = rng() * 1.4 - 0.18
    }
    if (Math.abs(x) < 0.7 && Math.abs(z) < 0.72) z += 1.41
    dummy.rotation.set(-1.52 + rng() * 0.23, 0, rng() * 6.28)
    dummy.scale.setScalar(1.85 + rng() * 2.4)
    dummy.position.set(x, bed === 'garden' ? -1.32 : -1.299, z)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }
  return mesh
}

export function wind(lib: Library, paint: Surfaces) {
  const group = new Group()
  const rng = randomStream(11)
  const models = lib.parts.canopy.map((p) => wire(model(p)))
  const units = Array.from({ length: 33 }, (_, i) => {
    const geo = models[i % models.length]
    const maple = paint.mesh(geo, 'petal')
    const scale = 1.35 + rng() * 2.26
    maple.scale.setScalar(scale)
    group.add(maple)
    return { maple, phase: rng(), x: rng() * 10 - 6.2, z: rng() * 7.5 - 5, speed: rng() * 0.4 + 0.32 }
  })
  function move(t: number, wind: number) {
    for (const { maple, phase, x, z, speed } of units) {
      const a = phase * 44.22 + t * speed + wind * 6.28
      const y = 4.6 - ((phase + t * 0.034 * speed + wind * 0.68) % 1) * 9.2
      maple.position.set(x + 0.53 * Math.sin(a) + y * 0.21, y, z + Math.cos(a * 0.37) * 0.31)
      maple.rotation.set(Math.sin(a), 1.6 * Math.cos(a * 0.86), a * 0.65)
    }
  }
  return { group, move }
}

// Low trees and weathered stone form the near edge of the promontory.
// Use a subset of the original slope trees and garden boulders.
export function headland(lib: Library, paint: Surfaces, small: boolean) {
  const rng = randomStream(14512)
  const head = new Group()
  const cursor = new Object3D()
  const source = lib.parts.terrace.filter((s) => s.name.startsWith('Boulder'))
  for (let k = 0; k < 4; k++) {
    const geo = model(source[k]).clone()
    geo.computeBoundingBox()
    const ext = geo.boundingBox!.getSize(new Vector3())
    geo.center()
    geo.scale(1 / ext.x, 1 / ext.y, 1 / ext.z)
    const blocks = new InstancedMesh(geo, paint.material('boulder'), 19)
    for (let j = 0; j < 19; j++) {
      const a = ((j * 4 + k) * Math.PI) / 38
      const f = rng()
      const radius = 0.795 + 0.13 * rng() + f * 0.33 + 0.12 * Math.cos(4 * a)
      cursor.position.set(Math.cos(a) * radius, -1.04 - f * 0.42 + 0.08 * rng(), Math.sin(a) * radius)
      cursor.scale.set(0.55 + 0.26 * rng(), 0.45 + f * 0.75, 0.56 + 0.33 * rng())
      cursor.rotation.set(rng() * 0.27, a + 0.1, rng() * 0.31)
      cursor.updateMatrix()
      blocks.setMatrixAt(j, cursor.matrix)
    }
    head.add(blocks)
    const count = small ? 10 : 23
    const saplings = new InstancedMesh(model(lib.parts.sapling[k + 5]), paint.material('pine'), count)
    for (let j = 0; j < count; j++) {
      const theta = rng() * Math.PI
      const r = 0.93 + rng() * 0.72
      const h = 0.124 + rng() * 0.145
      cursor.scale.set(h * 1.1, h, h * 1.1)
      cursor.position.set(r * Math.cos(theta), -1.015 - 0.55 * (r - 0.9) - h * 0.34, r * Math.sin(theta))
      cursor.rotation.set(0, 6.28 * rng(), rng() * 0.23 - 0.115)
      cursor.updateMatrix()
      saplings.setMatrixAt(j, cursor.matrix)
    }
    head.add(saplings)
  }
  return head
}

export function nearLeaves(lib: Library, paint: Surfaces) {
  const scene = new Group()
  const specimen = wire(model(lib.parts.specimen[0]))
  const stalk = new TubeGeometry(
    new CatmullRomCurve3([
      new Vector3(-0.036, -0.98, 0.38),
      new Vector3(-0.097, -1.29, 0.395),
      new Vector3(-0.26, -1.63, 0.42),
      new Vector3(-0.28, -1.87, 0.52),
    ]),
    10,
    0.013,
    5,
  )
  const leaves = Array.from({ length: 3 }, () => {
    const branch = new Group()
    branch.add(paint.mesh(specimen, 'scarlet'), paint.mesh(stalk, 'twig'))
    scene.add(branch)
    return branch
  })
  // Close leaves take individual arcs along the plane of focus. Their path
  // is scroll-driven. A light flutter remains at rest in full-motion mode.
  function move(p: number, t: number, narrow: boolean) {
    const a = leaves[0],
      b = leaves[1],
      c = leaves[2]
    const arc = Math.sin(Math.PI * clamp(p / 0.3))
    const wave = t * 0.58 + p * 23
    const x = narrow ? -1.13 : -1.397
    a.position.set(
      x + 0.194 * Math.sin(wave * 0.52) - arc * 0.38,
      0.36 + 0.157 * Math.sin(wave * 0.73) - p * 8,
      1.21 + 0.22 * Math.cos(wave),
    )
    a.rotation.set(
      0.24 + 0.49 * Math.sin(wave),
      0.23 + 0.24 * Math.sin(wave * 0.86),
      2.27 + 0.35 * Math.sin(wave) + p * 5.26,
    )
    a.scale.setScalar(narrow ? 0.079 : 0.084)
    b.position.set(
      1.537 + 0.17 * Math.sin(wave),
      -0.586 + 0.194 * Math.cos(0.69 * wave) - p * 5.3,
      0.91 + 0.35 * Math.cos(0.27 * wave),
    )
    b.rotation.set(
      -0.49 + 0.39 * Math.sin(wave * 0.74),
      0.21 + 0.41 * Math.cos(wave * 0.47),
      -1 + Math.sin(wave * 0.41) * 0.62 + p * 6.8,
    )
    b.scale.setScalar(0.114)
    c.position.set(
      -1.173 + 0.287 * Math.cos(wave * 0.37),
      2.04 - 0.215 * Math.sin(wave * 0.5) - p * 7.13,
      2.83,
    )
    c.rotation.set(
      0.48 + 0.65 * Math.cos(wave * 0.79),
      0.344 + 0.48 * Math.cos(wave * 0.52),
      0.72 + 0.46 * Math.cos(wave * 0.83),
    )
    c.scale.setScalar(0.097)
    scene.visible = p < 0.67
  }
  return { scene, move }
}
