import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  FrontSide,
  GLSL3,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Sphere,
  Vector3,
  type IUniform,
} from 'three'
import type { Box, SceneFile, SetHeader } from './load.ts'
import { glsl } from './glsl/index.ts'
import solidVertex from './glsl/solid.vert?raw'
import solidFragment from './glsl/solid.frag?raw'
import leafVertex from './glsl/leaf.vert?raw'
import leafFragment from './glsl/leaf.frag?raw'
import twigVertex from './glsl/twig.vert?raw'
import ridgeVertex from './glsl/ridge.vert?raw'
import ridgeFragment from './glsl/ridge.frag?raw'

export type Shared = Record<string, IUniform>

const boxed = ({ low, step }: Box) => ({
  uLow: { value: new Vector3(...low) },
  uStep: { value: new Vector3(...step) },
})

function material(vertex: string, fragment: string, uniforms: Shared, defines: string[], side: typeof DoubleSide | typeof FrontSide = DoubleSide) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: glsl(vertex),
    fragmentShader: glsl(fragment),
    uniforms,
    defines: Object.fromEntries(defines.map((d) => [d, 1])),
    side,
  })
}

function place(mesh: Mesh, group: Group, name: string) {
  mesh.name = name
  // Never culled, so its size is not needed. Twigs have flat corners it could not measure.
  mesh.geometry.boundingSphere = new Sphere()
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  group.add(mesh)
  return mesh
}

// Give every triangle its own three corners. That is what lets a triangle carry
// its centre, shrink on its own and draw its own outline.
function unweld(points: Uint16Array, normals: Int8Array | null, index: Uint32Array, { low, step }: Box, centres: boolean) {
  const count = index.length
  const at = new Uint16Array(count * 4),
    facing = new Int8Array(count * 4),
    centre = centres ? new Uint16Array(count * 4) : null
  const p = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  for (let t = 0; t < count; t += 3) {
    for (let c = 0; c < 3; c++) {
      const v = index[t + c] * 4,
        o = (t + c) * 4
      for (let k = 0; k < 4; k++) at[o + k] = points[v + k]
      for (let k = 0; k < 3; k++) p[c * 3 + k] = low[k] + step[k] * points[v + k]
      if (normals) for (let k = 0; k < 3; k++) facing[o + k] = normals[v + k]
    }
    if (!normals) {
      const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2]
      const bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2]
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx
      const s = 127 / (Math.hypot(x, y, z) || 1)
      for (let c = 0; c < 3; c++) {
        facing[(t + c) * 4] = x * s
        facing[(t + c) * 4 + 1] = y * s
        facing[(t + c) * 4 + 2] = z * s
      }
    }
    if (centre) {
      const seed = ((t * 2654435761) >>> 0) / 65537
      for (let c = 0; c < 3; c++) {
        for (let k = 0; k < 3; k++)
          centre[(t + c) * 4 + k] = (at[t * 4 + k] + at[(t + 1) * 4 + k] + at[(t + 2) * 4 + k]) / 3
        centre[(t + c) * 4 + 3] = seed
      }
    }
  }
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(at, 4)
  geometry.setAttribute('position', position)
  geometry.setAttribute('place', position)
  geometry.setAttribute('facing', new BufferAttribute(facing, 4, true))
  if (centre) geometry.setAttribute('centre', new BufferAttribute(centre, 4))
  return geometry
}

// The room's outer walls face inwards only, so the camera can look in from outside.
function shell(shared: Shared) {
  const at: number[] = [],
    facing: number[] = []
  const [x0, x1, y0, y1, z0, z1] = [-4, 2.3, -0.96, 1.8, 0.62, 7.8]
  // The side the camera leaves through stays as dark as the space behind it.
  const wall = (o: number[], u: number[], v: number[], n: number[], nu: number, nv: number, lit = 1) => {
    const corner = (i: number, j: number) => {
      const p = [0, 1, 2].map((k) => o[k] + (u[k] * i) / nu + (v[k] * j) / nv)
      const open = Math.exp(-Math.max(0, p[2] - 1.1) / 2.6)
      const edge = Math.min(1, 0.25 + 1.1 * Math.min((i / nu) * 4, ((nu - i) / nu) * 4, (j / nv) * 3 + 0.25, ((nv - j) / nv) * 3 + 0.25))
      at.push(...p, Math.round(255 * lit * (0.1 + 0.5 * open)) | (Math.round(255 * lit * edge) << 8))
      facing.push(...n, 0)
    }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        corner(i, j), corner(i + 1, j), corner(i + 1, j + 1)
        corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)
      }
  }
  const [dx, dy, dz] = [x1 - x0, y1 - y0, z1 - z0]
  wall([x0, y0, z1], [0, 0, -dz], [0, dy, 0], [1, 0, 0], 10, 4, 0)
  wall([x1, y0, z0], [0, 0, dz], [0, dy, 0], [-1, 0, 0], 10, 4)
  wall([x1, y0, z1], [-dx, 0, 0], [0, dy, 0], [0, 0, -1], 9, 4)
  wall([x0, y1, z0], [dx, 0, 0], [0, 0, dz], [0, -1, 0], 9, 10, 0)
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array(at), 4)
  geometry.setAttribute('position', position)
  geometry.setAttribute('place', position)
  geometry.setAttribute('facing', new BufferAttribute(new Float32Array(facing), 4))
  // Only the cutaway surfaces fade. The measured room stays opaque.
  const walls = material(solidVertex, solidFragment, {
    ...shared, uLow: { value: new Vector3() }, uStep: { value: new Vector3(1, 1, 1) },
  }, ['ROOM', 'CUTAWAY'], FrontSide)
  walls.transparent = true
  walls.depthWrite = false
  const mesh = new Mesh(geometry, walls)
  mesh.renderOrder = 12
  return mesh
}

// Mix the order of the leaves, so drawing only the first part thins every branch evenly.
function mixed<T extends Uint16Array | Int8Array>(source: T, from: number, to: number, size: number): T {
  const count = to - from,
    result = source.slice(from * size, to * size) as T
  const step = count % 7919 ? 7919 : 7927
  for (let i = 0; i < count; i++) {
    const at = (from + ((i * step) % count)) * size
    for (let k = 0; k < size; k++) result[i * size + k] = source[at + k]
  }
  return result
}

function leafGeometry(proto: number[][], faces: number[][]) {
  const corners = new Float32Array(faces.length * 12)
  faces.flat().forEach((v, i) => corners.set([...proto[v], 0], i * 4))
  return new BufferAttribute(corners, 4)
}

export class World {
  readonly seen = new Group()
  readonly rest = new Group()
  readonly ridge = new Group()
  readonly shell: Mesh
  private leaves: { geometry: InstancedBufferGeometry; shapes: BufferAttribute[]; count: number }[] = []
  // Triangles on screen from the seat, by group. Filled while building.
  readonly triangles = { seen: 0, rest: 0 }

  constructor(file: SceneFile<SetHeader>, shared: Shared) {
    const { solids, leaves, twigs, ridge } = file.header
    for (const layer of solids) {
      const points = new Uint16Array(file.vertices(layer.vertices))
      const normals = layer.normals ? new Int8Array(file.vertices(layer.normals)) : null
      const uniforms = { ...shared, ...boxed(layer) }
      const kind = layer.name.toUpperCase()
      const seen = file.triangles(layer.seen),
        rest = file.triangles(layer.rest)
      place(new Mesh(unweld(points, normals, seen, layer, false), material(solidVertex, solidFragment, uniforms, [kind])), this.seen, layer.name)
      place(new Mesh(unweld(points, normals, rest, layer, true), material(solidVertex, solidFragment, uniforms, [kind, 'REST'])), this.rest, layer.name + ' rest')
      this.triangles.seen += seen.length / 3
      this.triangles.rest += rest.length / 3
    }
    for (const leaf of leaves) {
      const where = new Uint16Array(file.vertices(leaf.place)),
        frame = new Int8Array(file.vertices(leaf.frame))
      const shapes = leaf.levels.map((faces) => leafGeometry(leaf.proto, faces))
      const uniforms = { ...shared, ...boxed(leaf), uReach: { value: leaf.reach } }
      const add = (from: number, to: number, group: Group, defines: string[]) => {
        const geometry = new InstancedBufferGeometry()
        geometry.setAttribute('position', shapes[1])
        geometry.setAttribute('proto', shapes[1])
        geometry.setAttribute('place', new InstancedBufferAttribute(mixed(where, from, to, 4), 4))
        const axes = new InstancedInterleavedBuffer(mixed(frame, from, to, 8), 8)
        geometry.setAttribute('along', new InterleavedBufferAttribute(axes, 4, 0, true))
        geometry.setAttribute('across', new InterleavedBufferAttribute(axes, 4, 4, true))
        geometry.instanceCount = to - from
        place(new Mesh(geometry, material(leafVertex, leafFragment, uniforms, defines)), group, leaf.name)
        this.leaves.push({ geometry, shapes, count: to - from })
      }
      add(0, leaf.seen, this.seen, [])
      add(leaf.seen, leaf.count, this.rest, ['REST'])
    }
    {
      const data = new Uint16Array(file.vertices(twigs.data))
      const corners = [-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1]
      const corner = new BufferAttribute(new Float32Array(corners), 2)
      const uniforms = { ...shared, ...boxed(twigs), uThick: { value: twigs.thick } }
      const add = (from: number, to: number, group: Group, defines: string[]) => {
        const geometry = new InstancedBufferGeometry()
        geometry.setAttribute('position', corner)
        geometry.setAttribute('corner', corner)
        const ends = new InstancedInterleavedBuffer(data.slice(from * 8, to * 8), 8)
        geometry.setAttribute('from', new InterleavedBufferAttribute(ends, 4, 0))
        geometry.setAttribute('to', new InterleavedBufferAttribute(ends, 4, 4))
        geometry.instanceCount = to - from
        place(new Mesh(geometry, material(twigVertex, solidFragment, uniforms, ['WOOD', ...defines])), group, 'twigs')
      }
      add(0, twigs.seen, this.seen, [])
      add(twigs.seen, twigs.count, this.rest, ['REST'])
      this.triangles.seen += twigs.seen * 2
      this.triangles.rest += (twigs.count - twigs.seen) * 2
    }
    {
      const data = new Int16Array(file.vertices(ridge.place))
      const field = {
        uFieldLow: { value: new Vector3(...ridge.low) },
        uFieldStep: { value: new Vector3(...ridge.step) },
        uReach: { value: ridge.reach },
      }
      for (const tree of ridge.species) {
        const geometry = new InstancedBufferGeometry()
        const corners = new BufferAttribute(new Uint16Array(file.vertices(tree.vertices)), 4)
        geometry.setAttribute('position', corners)
        geometry.setAttribute('place', corners)
        geometry.setIndex(new BufferAttribute(Uint16Array.from(file.triangles(tree.index)), 1))
        const slice = data.slice(tree.from * 12, (tree.from + tree.count) * 12)
        const rows = new InstancedInterleavedBuffer(slice, 12)
        const foot = new InstancedInterleavedBuffer(new Uint16Array(slice.buffer), 12)
        geometry.setAttribute('where', new InterleavedBufferAttribute(foot, 3, 0))
        geometry.setAttribute('rowX', new InterleavedBufferAttribute(rows, 3, 3, true))
        geometry.setAttribute('rowY', new InterleavedBufferAttribute(rows, 3, 6, true))
        geometry.setAttribute('rowZ', new InterleavedBufferAttribute(rows, 3, 9, true))
        geometry.instanceCount = tree.count
        place(new Mesh(geometry, material(ridgeVertex, ridgeFragment, { ...shared, ...boxed(tree), ...field }, ['TREE'])), this.ridge, tree.kind)
      }
      const geometry = new BufferGeometry()
      const corners = new BufferAttribute(new Uint16Array(file.vertices(ridge.slope.vertices)), 4)
      geometry.setAttribute('position', corners)
      geometry.setAttribute('place', corners)
      geometry.setIndex(new BufferAttribute(Uint16Array.from(file.triangles(ridge.slope.index)), 1))
      place(new Mesh(geometry, material(ridgeVertex, ridgeFragment, { ...shared, ...boxed(ridge.slope) }, [])), this.ridge, 'slope')
    }
    this.shell = place(shell(shared), this.rest, 'shell')
    this.detail(2)
  }

  // 0 keeps every lobe, 1 keeps the outline, 2 keeps the points.
  detail(level: 0 | 1 | 2) {
    for (const { geometry, shapes } of this.leaves) {
      geometry.setAttribute('position', shapes[level])
      geometry.setAttribute('proto', shapes[level])
    }
  }
  // Draw a share of the leaves, a little larger, so the crowns stay full.
  thin(share: number) {
    for (const { geometry, count } of this.leaves) geometry.instanceCount = Math.ceil(count * share)
  }
  get leafTriangles() {
    let seen = 0
    for (const { geometry } of this.leaves.filter((_, i) => i % 2 === 0)) seen += (geometry.getAttribute('proto').count / 3) * geometry.instanceCount
    return seen
  }
}
