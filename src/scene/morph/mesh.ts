import {
  BufferAttribute,
  DoubleSide,
  Group,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three'
import { maple, evergreen } from '../canopy.ts'
import { sweepAt, spanOf, fieldOfView } from '../arc.ts'
import vertexShader from '../glsl/turn.vert?raw'
import fragmentShader from '../glsl/turn.frag?raw'
import type { Transport, Pose } from './pair.ts'

// Light carried by the matched prop. The cup and parasol pick up only
// bounce light, while the paper lanterns light their surroundings.
const power = [1, 1, 0.43, 1, 1, 0.24, 0.12, 0.16, 0.7, 1]

function batch(values: Float32Array, links?: Float32Array) {
  const g = new InstancedBufferGeometry()
  const leaf = maple(4)
  const src = links ? leaf.points : [1, 0, 0, 0, 1, 0, 0, 0, 1]
  if (links) {
    const dest = evergreen().points
    // Both leaf templates share a centre and a complete closed rim.
    // Interpolate the shorter rim along its edges, keeping the stem fixed.
    const alternate = src.map((_, i) => {
      if (i < 3) return dest[i]
      const p = 1 + ((Math.floor(i / 3) - 1) * (dest.length - 6)) / (src.length - 6)
      const a = dest[3 * Math.floor(p) + (i % 3)],
        b = dest[3 * Math.ceil(p) + (i % 3)]
      return a + (p - Math.floor(p)) * (b - a)
    })
    const joints = new InstancedInterleavedBuffer(links, 8)
    g.setAttribute('stemA', new InterleavedBufferAttribute(joints, 4, 0))
    g.setAttribute('stemB', new InterleavedBufferAttribute(joints, 4, 4))
    // One closed, tapered shoot per leaf in the same instanced draw.
    // The two rings use z=2 and z=3, well outside either leaf template.
    const count = src.length / 3
    const support: number[] = []
    for (let i = 0; i < 6; i++) {
      const theta = (i * 2 * Math.PI) / 3
      src.push(Math.cos(theta), Math.sin(theta), i < 3 ? 2 : 3)
      alternate.push(0, 0, 0)
      leaf.veins.push(0, 0)
      if (i < 3) {
        const a = count + i,
          b = count + ((i + 1) % 3)
        support.push(a, b, b + 3, a, b + 3, a + 3)
      }
    }
    support.push(count, count + 2, count + 1, count + 3, count + 4, count + 5)
    g.setAttribute('rib', new BufferAttribute(new Float32Array(leaf.veins), 2))
    g.setAttribute('sprig', new BufferAttribute(new Float32Array(alternate), 3))
    // A shorter draw range alone would cut the maple in half. Keep every
    // second point around its entire outline at the lower budget.
    const rim = (stride: number) => {
      const indices = []
      for (let i = 1; i < count - 1; i += stride) indices.push(0, i, i + stride)
      return new BufferAttribute(new Uint16Array([...indices, ...support]), 1)
    }
    g.userData.full = rim(1)
    g.userData.low = rim(2)
    g.setIndex(g.userData.full)
  } else g.setIndex([0, 1, 2])
  g.setAttribute('position', new BufferAttribute(new Float32Array(src), 3))
  const data = new InstancedInterleavedBuffer(values, 20)
  for (const [d, k] of [
    [0, 'A'],
    [10, 'B'],
  ] as const) {
    for (const [name, o] of [
      ['base', 0],
      ['one', 3],
      ['two', 6],
      ['kind', 9],
    ] as const)
      g.setAttribute(name + k, new InterleavedBufferAttribute(data, o === 9 ? 1 : 3, d + o))
  }
  g.instanceCount = values.length / 20
  return g
}

export class EvolvingMesh {
  readonly world = new Group()
  private lens = new PerspectiveCamera(45, 1, 0.005, 160)
  private uniforms = {
    uStart: { value: new Matrix4() },
    uEnd: { value: new Matrix4() },
    uStep: { value: 0 },
    uLamp: { value: new Vector4() },
    uTurn: { value: 0 },
    uGate: { value: new Vector2() },
    uRange: { value: new Vector2() },
  }
  private upload: 'new' | 'compiling' | 'ready' | 'done' = 'new'
  private readonly center: number[]
  private origin = new Vector3()
  private dest = new Vector3()
  private point = new Vector4()
  private stone: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private trees: Mesh<InstancedBufferGeometry, ShaderMaterial>
  constructor(data: Transport) {
    this.center = data.center
    const add = (values: Float32Array, canopy: boolean) => {
      const model = new Mesh(
        batch(values, canopy ? data.links : undefined),
        new ShaderMaterial({
          uniforms: this.uniforms,
          side: DoubleSide,
          vertexShader,
          fragmentShader,
          defines: canopy ? { CANOPY: 1 } : {},
        }),
      )
      model.frustumCulled = false
      this.world.add(model)
      return model
    }
    this.stone = add(data.faces, false)
    this.trees = add(data.branches, true)
  }
  get pending() {
    return this.upload === 'new' || this.upload === 'ready'
  }
  // Compile without blocking the landing frame. Three binds the vertex
  // buffers before it checks the instance count. With zero instances the
  // next idle frame uploads the mesh without issuing a geometry draw.
  prime(renderer: WebGLRenderer) {
    if (this.upload === 'new') {
      this.upload = 'compiling'
      void renderer.compileAsync(this.world, this.lens).then(() => {
        if (this.upload === 'compiling') this.upload = 'ready'
      })
      return true
    }
    if (this.upload !== 'ready') return false
    const a = this.stone.geometry,
      b = this.trees.geometry
    const solids = a.instanceCount,
      leaves = b.instanceCount
    a.instanceCount = b.instanceCount = 0
    try {
      renderer.render(this.world, this.lens)
      this.upload = 'done'
    } finally {
      a.instanceCount = solids
      b.instanceCount = leaves
    }
    return true
  }
  // Match registerVertex in turn.vert to keep the light attached as
  // the pointer moves the registered cameras.
  private lamp(o: number, target: Vector3, chart: Matrix4, range: number, angle: number) {
    const p = this.point.set(this.center[o], this.center[o + 1], this.center[o + 2], 1).applyMatrix4(chart)
    const gate = this.uniforms.uGate.value
    const x = (p.x * gate.x) / range,
      y = (p.y * gate.y) / range,
      z = -p.w / range
    const c = Math.cos(angle),
      s = Math.sin(angle)
    target.set(x * c - z * s, y, x * s + z * c)
  }
  draw(renderer: WebGLRenderer, a: Pose, b: Pose, aspect: number, q: number, step: number, low: boolean) {
    this.upload = 'done'
    const lens = this.lens,
      u = this.uniforms
    const arc = fieldOfView(aspect),
      k = Math.tan(0.5 * arc),
      angle = arc * spanOf(step, aspect)
    const t = sweepAt(q)
    lens.aspect = aspect
    lens.fov = (2 * Math.atan(k / aspect) * 180) / Math.PI
    lens.updateProjectionMatrix()
    const yaw = angle * t
    const track = 0.033 * Math.sin(t * Math.PI) * Math.min(1, aspect)
    lens.position.set(track * Math.cos(yaw), 0.009 * Math.sin(2 * t * Math.PI), track * Math.sin(yaw))
    lens.rotation.y = -yaw
    u.uStart.value.fromArray(a.clip)
    u.uEnd.value.fromArray(b.clip)
    u.uTurn.value = angle
    u.uRange.value.set(a.range, b.range)
    u.uGate.value.set(k, k / aspect)
    u.uStep.value = t
    this.lamp(0, this.origin, u.uStart.value, a.range, 0)
    this.lamp(3, this.dest, u.uEnd.value, b.range, angle)
    lens.updateMatrixWorld()
    const p = this.origin.lerp(this.dest, t).applyMatrix4(lens.matrixWorldInverse)
    u.uLamp.value.set(p.x, p.y, p.z, power[step] + (power[step + 1] - power[step]) * t)
    const leaves = this.trees.geometry
    leaves.setIndex(low ? leaves.userData.low : leaves.userData.full)

    renderer.render(this.world, lens)
  }
  dispose() {
    this.upload = 'done'
    for (const m of [this.stone, this.trees]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
