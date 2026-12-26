import { BufferAttribute, BufferGeometry, DoubleSide, GLSL3, Group, Matrix4, Mesh, ShaderMaterial, Vector3, Vector4 } from 'three'
import type { LanternHeader, LanternPart, SceneFile } from './load.ts'
import type { Shared } from './world.ts'
import { glsl } from './glsl/index.ts'
import vertex from './glsl/lantern.vert?raw'
import fragment from './glsl/lantern.frag?raw'

// The five groups that carry a label. Order matches the labels on the page.
export const regions = ['chain', 'roof', 'frame', 'paper', 'base'] as const
const regionOf: Record<string, number> = {
  'Forged chain': 0, Bracket: 0, 'Hook collar': 0,
  'Weather cap': 1, 'Upturned horn': 1, 'Lip of eaves': 1, 'Lotus finial': 1, Bell: 1, Tongue: 1,
  Frame: 2, Openwork: 2, 'Gilded seam': 2, 'Bronze filament': 2,
  'Pleated washi': 3,
  'Lower pan': 4, Rim: 4, Trim: 4, 'Lotus drop': 4, 'Lotus edge': 4,
}
// How far each kind of part travels when the lantern opens: up, and outwards.
const travel: Record<string, [up: number, out: number]> = {
  Bracket: [0.34, 0], 'Hook collar': [0.31, 0],
  'Lotus finial': [0.142, 0], 'Weather cap': [0.098, 0], 'Upturned horn': [0.098, 0.036], 'Lip of eaves': [0.056, 0],
  Bell: [0.03, 0.062], Tongue: [0.044, 0.05],
  Frame: [0, 0.052], 'Gilded seam': [0, 0.074], Openwork: [0, 0.1], 'Bronze filament': [0, 0.034],
  Rim: [-0.034, 0], Trim: [-0.056, 0], 'Lower pan': [-0.088, 0], 'Lotus edge': [-0.118, 0], 'Lotus drop': [-0.146, 0],
}

// How far towards the rim a label points, for each region.
const edge = [0.6, 0.93, 1, 0.45, 0.9]

function normals(position: Float32Array, index: Uint32Array) {
  const n = new Float32Array(position.length)
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
    const ux = position[b] - position[a], uy = position[b + 1] - position[a + 1], uz = position[b + 2] - position[a + 2]
    const vx = position[c] - position[a], vy = position[c + 1] - position[a + 1], vz = position[c + 2] - position[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const v of [a, b, c]) {
      n[v] += x
      n[v + 1] += y
      n[v + 2] += z
    }
  }
  return n
}

export class Lantern {
  readonly group = new Group()
  readonly turn = new Matrix4()
  readonly heavy: Mesh
  readonly light: Mesh
  readonly counts = regions.map(() => ({ before: 0, after: 0 }))
  readonly centres: Vector3[]
  readonly uniforms: Shared
  private parts: Vector4[]
  private homes: { region: number; centre: Vector3; weight: number; reach: number }[] = []
  private spot = new Vector3()

  constructor(file: SceneFile<LanternHeader>, shared: Shared) {
    const { parts } = file.header
    let link = 0
    this.parts = parts.map((part) => {
      const kind = part.name.split('.')[0]
      const points = new Uint16Array(file.vertices(part.light.vertices))
      const centre = new Vector3()
      const n = points.length / 4
      for (let v = 0; v < n; v++)
        centre.add(new Vector3(...[0, 1, 2].map((k) => part.low[k] + part.step[k] * points[4 * v + k])))
      centre.divideScalar(n)
      const wide = (part.step[0] * 65535) / 2
      this.homes.push({ region: regionOf[kind], centre: centre.clone(), weight: n, reach: Math.hypot(centre.x, centre.z) < 0.02 ? wide : 0 })
      if (kind === 'Forged chain') {
        // Links spread evenly from the finial to the hook.
        link++
        return new Vector4(0, 0.15 + (centre.y - 0.22) * 0.36, 0, 0)
      }
      const [up, out] = travel[kind] ?? [0, 0]
      const flat = Math.hypot(centre.x, centre.z)
      return new Vector4(flat > 0.02 ? (centre.x / flat) * out : 0, up, flat > 0.02 ? (centre.z / flat) * out : 0, 0)
    })
    this.uniforms = {
      ...shared,
      uParts: { value: this.parts },
      uLows: { value: parts.map((p) => new Vector3(...p.low)) },
      uSteps: { value: parts.map((p) => new Vector3(...p.step)) },
      uOpen: { value: 0 },
      uSettle: { value: 0 },
      uTurn: { value: this.turn },
      uReal: { value: 0 },
      uWire: { value: 0 },
      uFlame: { value: 1 },
      uFocus: { value: -1 },
      uFocusing: { value: 0 },
    }
    const material = (defines: Record<string, number>) =>
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: glsl(vertex),
        fragmentShader: glsl(fragment),
        uniforms: this.uniforms,
        defines,
        side: DoubleSide,
      })
    this.heavy = new Mesh(this.build(file, parts, 'full'), material({ HEAVY: 1 }))
    this.light = new Mesh(this.build(file, parts, 'light'), material({}))
    for (const mesh of [this.heavy, this.light]) {
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      this.group.add(mesh)
    }
    this.centres = regions.map((_, region) => {
      const c = new Vector3()
      let w = 0
      this.homes.forEach((h) => {
        if (h.region !== region) return
        c.addScaledVector(h.centre, h.weight)
        w += h.weight
      })
      return c.divideScalar(w)
    })
  }

  private build(file: SceneFile<LanternHeader>, parts: LanternPart[], which: 'full' | 'light') {
    const decoded = parts.map((part) => ({
      part,
      data: new Uint16Array(file.vertices(part[which].vertices)),
      index: file.triangles(part[which].index),
    }))
    const total = decoded.reduce((s, d) => s + d.index.length, 0)
    const from = new Uint16Array(total * 4),
      onto = which === 'full' ? new Uint16Array(total * 4) : null,
      facing = new Int8Array(total * 4),
      tag = new Uint8Array(total * 2)
    let o = 0
    decoded.forEach(({ part, data, index }, id) => {
      const stride = which === 'full' ? 8 : 4
      const n = data.length / stride
      const xyz = new Float32Array(n * 3)
      for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) xyz[3 * v + k] = part.low[k] + part.step[k] * data[stride * v + k]
      const normal = normals(xyz, index)
      const region = regionOf[part.name.split('.')[0]]
      const kind = part.kind === 'paper' ? 1 : part.kind === 'gold' ? 2 : 0
      this.counts[region][which === 'full' ? 'before' : 'after'] += index.length / 3
      for (const v of index) {
        for (let k = 0; k < 3; k++) from[4 * o + k] = data[stride * v + k]
        if (onto) for (let k = 0; k < 3; k++) onto[4 * o + k] = data[stride * v + 4 + k]
        const s = 127 / (Math.hypot(normal[3 * v], normal[3 * v + 1], normal[3 * v + 2]) || 1)
        for (let k = 0; k < 3; k++) facing[4 * o + k] = normal[3 * v + k] * s
        tag[2 * o] = id
        tag[2 * o + 1] = kind * 16 + region
        o++
      }
    })
    const geometry = new BufferGeometry()
    const position = new BufferAttribute(from, 4)
    geometry.setAttribute('position', position)
    geometry.setAttribute('from', position)
    if (onto) geometry.setAttribute('onto', new BufferAttribute(onto, 4))
    geometry.setAttribute('facing', new BufferAttribute(facing, 4, true))
    geometry.setAttribute('part', new BufferAttribute(tag, 2))
    return geometry
  }

  // Where the line of a label should end: on the side of the group that faces the
  // label. The weights shift smoothly from part to part while the lantern turns.
  anchor(region: number, open: number, right: Vector3, out: Vector3) {
    let total = 0
    out.set(0, 0, 0)
    this.homes.forEach((home, i) => {
      if (home.region !== region) return
      const p = this.parts[i],
        at = this.spot
      at.set(home.centre.x + p.x * open, home.centre.y + p.y * open, home.centre.z + p.z * open).applyMatrix4(this.turn)
      // Rings and panels are centred on the axis, so step out to their edge.
      at.addScaledVector(right, home.reach * edge[region])
      // The chain runs out of the picture, so its label holds on to the lowest links.
      const w = Math.exp(at.dot(right) * 90 - (region === 0 ? at.y * 30 : 0))
      out.addScaledVector(at, w)
      total += w
    })
    return out.divideScalar(total)
  }
}
