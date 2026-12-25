import { outlines } from './outline.ts'
import { addGrove } from './canopy.ts'
export { leafBudget } from './canopy.ts'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
  Texture,
  RepeatWrapping,
} from 'three'
import { groupIndex } from '../parts.ts'
import type { Part, Lantern, Library } from './geometry.ts'
import spaceVertex from './glsl/space.vert?raw'
import spaceFragment from './glsl/space.frag?raw'
import lampVertex from './glsl/surface.vert?raw'
import lampFragment from './glsl/surface.frag?raw'
import courtVertex from './glsl/court.vert?raw'
import courtFragment from './glsl/court.frag?raw'

function imageTexture(img: Library['radiance']) {
  const t = new Texture(img)
  t.flipY = !('close' in img)
  t.needsUpdate = true
  return t
}

export function globals(lib: Library) {
  const light = imageTexture(lib.radiance)
  const sky = imageTexture(lib.horizon)
  const paper = imageTexture(lib.washi)
  sky.wrapS = light.wrapS = paper.wrapS = RepeatWrapping
  return {
    uTime: { value: 0 },
    uLight: { value: 1 },
    uDirect: { value: false },
    uSelected: { value: -1 },
    uLow: { value: false },
    uRatio: { value: 1 },
    uPlate: { value: imageTexture(lib.opening) },
    uProbe: { value: light },
    uCanopy: { value: imageTexture(lib.canopy) },
    uHall: { value: imageTexture(lib.hall) },
    uHorizon: { value: sky },
    uWashi: { value: paper },
    uName: { value: 1 },
    uArrival: { value: 0 },
    uMacro: { value: 0 },
  }
}
export type Globals = ReturnType<typeof globals>

// The horizon only contains the far valley, roofs, sky and volumetric light.
// All of the geometry between the starting camera and the trees is separate.
export function courtyard(lib: Library, u: Globals) {
  const geometry = new BufferGeometry()
  const cols = 512,
    rows = 256
  // Low-pass the ranges before decimation. The projected lighting still
  // uses the full 5,120 × 2,560 probe independent of the geometry density.
  const step = 4
  const width = cols / step,
    height = rows / step
  const positions = new Float32Array((width + 1) * (height + 1) * 3)
  const uv = new Float32Array((width + 1) * (height + 1) * 2)
  const faces: number[] = []
  // The Z pass jumps from rooftops to open sky over one ray.
  // Smooth inverse distance (not colour) to avoid stretching those edges
  // across the backdrop as the eye leaves the reference position.
  let inv = Float32Array.from(lib.ranges, (x) => x / (0.12 * 65535))
  const radius = 7
  for (let pass = 0; pass < 6; pass++) {
    const result = new Float32Array(inv.length)
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        let sum = 0
        for (let t = -radius; t <= radius; t++) {
          const index =
            pass % 2 ? Math.max(0, Math.min(rows - 1, y + t)) * cols + x : y * cols + ((x + t + cols) % cols)
          sum += inv[index]
        }
        result[y * cols + x] = sum / (2 * radius + 1)
      }
    inv = result
  }
  for (let y = 0; y <= height; y++) {
    const v = Math.min(y * step, rows - 1)
    const lat = ((v + 0.5) / rows - 0.5) * Math.PI
    for (let x = 0; x <= width; x++) {
      const lon = ((x * step + 0.5) / cols - 0.5) * 2 * Math.PI
      const i = y * (width + 1) + x
      const d = 1 / inv[v * cols + ((x * step) % cols)]
      positions[3 * i] = Math.sin(lon) * Math.cos(lat) * d
      positions[3 * i + 1] = Math.sin(lat) * d
      positions[3 * i + 2] = -Math.cos(lon) * Math.cos(lat) * d
      uv[2 * i] = (x * step + 0.5) / cols
      uv[2 * i + 1] = (v + 0.5) / rows
      if (y > 0 && x > 0) {
        const j = i - width - 1
        faces.push(j - 1, j, i - 1, i - 1, j, i)
      }
    }
  }
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setIndex(faces)
  const backdrop = new Mesh(
    geometry,
    new ShaderMaterial({
      vertexShader: courtVertex,
      fragmentShader: courtFragment,
      uniforms: u,
      side: DoubleSide,
    }),
  )
  backdrop.name = 'Blue hour · range mesh'
  backdrop.frustumCulled = false
  return backdrop
}

export function garden(lib: Library, uniforms: Globals) {
  const group = new Group()
  group.name = 'Kōyō · architecture and garden'
  const wire = outlines(uniforms.uLight, true)
  const edges = new Group()
  edges.name = 'architecture-edges'
  group.add(edges)
  function add(geometry: BufferGeometry, name: string, flags: string[]) {
    const material = new ShaderMaterial({
      vertexShader: spaceVertex,
      fragmentShader: spaceFragment,
      uniforms,
      side: DoubleSide,
      defines: Object.fromEntries(flags.map((key) => [key, 1])),
    })
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    group.add(mesh)
    edges.add(new Mesh(geometry, wire))
    return mesh
  }
  for (const { name, position, index } of lib.space.shapes) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(position, 3))
    geo.setIndex(new BufferAttribute(index, 1))
    const flags: Record<string, string> = {
      temple: 'HALL',
      paper: 'DOOR',
      shoji: 'DOOR',
      fern: 'FERN',
      bark: 'PLANT',
      twig: 'PLANT',
      far: 'PLANT',
    }
    add(geo, name, flags[name] ? [flags[name]] : [])
  }
  addGrove(group, lib.grove.plants, uniforms, '03')
  return group
}

function topology(part: Part) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(part.position, 3))
  geometry.setIndex(new BufferAttribute(part.index, 1))
  geometry.computeVertexNormals()
  const result = geometry.toNonIndexed()
  geometry.dispose()
  const edges = new Uint8Array(part.index.length * 3)
  for (let i = 0; i < part.index.length; i++) edges[i * 3 + (i % 3)] = 1
  result.setAttribute('edge', new BufferAttribute(edges, 3))
  return result
}

export function lantern(lib: Lantern, uniforms: Globals) {
  const group = new Group()
  const materials = new Map<string, ShaderMaterial>()
  for (const part of lib.parts) {
    const name = part.name.split('.')[0]
    const zone =
      part.kind === 'paper'
        ? 1
        : part.kind === 'gold'
          ? 2
          : name === 'Forged chain' || name === 'Bracket'
            ? 3
            : name === 'Weather cap'
              ? 4
              : name === 'Openwork'
                ? 5
                : 0
    const region = groupIndex(name)
    const key = zone + '-' + region
    if (!materials.has(key)) {
      materials.set(
        key,
        new ShaderMaterial({
          name: part.kind + zone,
          vertexShader: lampVertex,
          fragmentShader: lampFragment,
          side: DoubleSide,
          uniforms: { ...uniforms, uZone: { value: zone }, uRegion: { value: region } },
        }),
      )
    }
    const piece = new Mesh(topology(part), materials.get(key))
    piece.name = part.name
    group.add(piece)
  }
  group.name = 'Tsuri-dōrō'
  return group
}
