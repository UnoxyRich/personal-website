import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
  Vector4,
  type IUniform,
  type Texture,
} from 'three'
import type { Piece, SurfaceField } from './geometry.ts'
import vertexShader from './glsl/surface.vert?raw'
import fragmentShader from './glsl/surface.frag?raw'

export const kinds = [
  'cypress',
  'lacquer',
  'brass',
  'paper',
  'cedar',
  'shoji',
  'floor',
  'foundation',
  'plaster',
  'timber',
  'vermilion',
  'tile',
  'windows',
  'gilt',
  'bark',
  'twig',
  'foliage',
  'leaf',
  'ribs',
  'water',
  'rock',
  'slate',
  'soil',
  'bamboo',
  'fern',
  'berry',
  'shrub',
  'flame',
  'bronze',
  'ridge',
  'pine',
  'petal',
  'moss',
  'boulder',
  'limb',
  'moon',
  'scarlet',
  'silk',
  'wick',
  'felt',
  'kawara',
  'crest',
  'gable',
  'sugi',
  'acer',
  'binding',
  'bench',
  'golden',
  'grass',
  'gravel',
] as const
export type Kind = (typeof kinds)[number]
const definitions = Object.fromEntries(kinds.map((name, index) => ['M_' + name.toUpperCase(), index]))

export function globals() {
  return {
    uTime: { value: 0 },
    uLight: { value: 0 },
    uRatio: { value: 1 },
    uMotion: { value: new Vector4() },
    uEvening: { value: new Vector4() },
    uWarm: { value: new Vector3() },
    uMoon: { value: new Vector3() },
    uGardenInverse: { value: new Matrix4() },
    uBark: { value: null as Texture | null },
    uSoil: { value: null as Texture | null },
    uVeins: { value: null as Texture | null },
    uShadow: { value: null as Texture | null },
    uShadowMatrix: { value: new Matrix4() },
    uPathShadow: { value: null as Texture | null },
    uPathMatrix: { value: new Matrix4() },
    uShadowPass: { value: false },
  }
}
export type Globals = ReturnType<typeof globals>

// Packed channels are linear shader inputs, including normals and heights.
export function textureField({ data, width, height }: SurfaceField) {
  const field = new DataTexture(data, width, height)
  field.wrapS = field.wrapT = RepeatWrapping
  field.magFilter = LinearFilter
  field.minFilter = LinearMipmapLinearFilter
  field.generateMipmaps = true
  field.anisotropy = 4
  field.needsUpdate = true
  return field
}

export function attribute(geo: BufferGeometry, name: string, values: Float32Array, size = 3) {
  geo.setAttribute(name, new BufferAttribute(values, size))
  return geo
}

export function model(piece: Piece) {
  const geo = attribute(new BufferGeometry(), 'position', piece.position)
  geo.setIndex(new BufferAttribute(piece.index, 1))
  geo.computeVertexNormals()
  if (piece.target) attribute(geo, 'aTarget', piece.target)
  if (piece.parameters) attribute(geo, 'aData', piece.parameters, 4)
  return geo
}

// Barycentric distances are attached to actual polygon edges, so the fine
// lines follow every bend, occlude correctly and stay one pixel wide.
export function wire(input: BufferGeometry, preserveDiagonals = false) {
  const result = input.index ? input.toNonIndexed() : input
  const pos = result.getAttribute('position')
  const edges = new Float32Array(pos.count * 3)
  const v1 = new Vector3(),
    v2 = new Vector3(),
    v3 = new Vector3()
  for (let i = 0; i < pos.count; i += 3) {
    let hide = -1
    if (!preserveDiagonals) {
      v1.fromBufferAttribute(pos, i)
      v2.fromBufferAttribute(pos, i + 1)
      v3.fromBufferAttribute(pos, i + 2)
      const a = v2.distanceToSquared(v3),
        b = v1.distanceToSquared(v3),
        c = v1.distanceToSquared(v2)
      hide = a > b && a > c ? 0 : b > c ? 1 : 2
    }
    for (let j = 0; j < 3; j++) {
      const k = (i + j) * 3
      edges[k + j] = 1
      if (hide >= 0) edges[k + hide] = 2
    }
  }
  return attribute(result, 'aEdge', edges)
}

export class Surfaces {
  uniforms: Globals
  private library = new Map<string, ShaderMaterial>()
  constructor(uniforms: Globals) {
    this.uniforms = uniforms
  }
  material(kind: Kind, deform = '') {
    const id = kind + deform
    const cached = this.library.get(id)
    if (cached) return cached
    const uniforms: Record<string, IUniform> = { ...this.uniforms, uKind: { value: kinds.indexOf(kind) } }
    const material = new ShaderMaterial({
      name: id,
      uniforms,
      side: DoubleSide,
      vertexShader,
      fragmentShader,
      defines: { ...definitions, ...(deform ? { ['FORM_' + deform]: 1 } : {}) },
    })
    Object.assign(material.defaultAttributeValues, {
      aTarget: [0, 0, 0],
      aData: [0, 0, 0, 0],
      aEdge: [2, 2, 2],
      aAxis: [0, 0, 0],
    })
    this.library.set(id, material)
    return material
  }
  mesh(geo: BufferGeometry, kind: Kind, deform = '') {
    const mesh = new Mesh(geo, this.material(kind, deform))
    mesh.name = kind
    if (deform) mesh.frustumCulled = false
    return mesh
  }
  // Batch fixed background parts by material. The moving objects retain
  // their individual pivots and draw calls.
  batch(pieces: Piece[]) {
    const scene = new Group()
    for (const kind of new Set(pieces.map((p) => p.material))) {
      const list = pieces.filter((p) => p.material === kind)
      const total = list.reduce((sum, p) => sum + p.position.length, 0)
      const pos = new Float32Array(total)
      const idx: number[] = []
      let offset = 0
      for (const item of list) {
        pos.set(item.position, offset)
        for (const i of item.index) idx.push(i + offset / 3)
        offset += item.position.length
      }
      const geometry = attribute(new BufferGeometry(), 'position', pos)
      geometry.setIndex(idx)
      geometry.computeVertexNormals()
      scene.add(this.mesh(geometry, kind as Kind))
    }
    return scene
  }
  group(pieces: Piece[], lines = false, deform = '') {
    const group = new Group()
    for (const piece of pieces) {
      const geo = model(piece)
      const child = this.mesh(lines ? wire(geo) : geo, piece.material as Kind, deform)
      child.name = piece.name
      group.add(child)
    }
    return group
  }
}
