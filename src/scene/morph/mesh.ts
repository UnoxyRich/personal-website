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
  type WebGLRenderer,
} from 'three'
import { maple, evergreen } from '../canopy.ts'
import { sweepAt, spanOf, fieldOfView } from '../arc.ts'
import vertexShader from '../glsl/turn.vert?raw'
import fragmentShader from '../glsl/turn.frag?raw'
import type { Transport, Pose } from './pair.ts'

function batch(values: Float32Array, canopy: boolean) {
  const g = new InstancedBufferGeometry()
  const src = canopy ? maple(4).points : [1, 0, 0, 0, 1, 0, 0, 0, 1]
  g.setAttribute('position', new BufferAttribute(new Float32Array(src), 3))
  if (canopy) {
    const dest = evergreen().points
    const alternate = src.map(
      (_, i) => dest[Math.round((Math.floor(i / 3) * (dest.length - 3)) / (src.length - 3)) * 3 + (i % 3)],
    )
    g.setAttribute('sprig', new BufferAttribute(new Float32Array(alternate), 3))
    const faces = []
    for (let i = 1; i < src.length / 3 - 1; i++) faces.push(0, i, i + 1)
    g.setIndex(faces)
  } else g.setIndex([0, 1, 2])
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
    uTurn: { value: 0 },
    uClock: { value: 0 },
    uGate: { value: new Vector2() },
    uRange: { value: new Vector2() },
  }
  private stone: Mesh<InstancedBufferGeometry, ShaderMaterial>
  private trees: Mesh<InstancedBufferGeometry, ShaderMaterial>
  constructor(data: Transport) {
    const add = (values: Float32Array, canopy: boolean) => {
      const model = new Mesh(
        batch(values, canopy),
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
  draw(
    renderer: WebGLRenderer,
    a: Pose,
    b: Pose,
    aspect: number,
    q: number,
    step: number,
    time: number,
    low: boolean,
  ) {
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
    u.uClock.value = time
    u.uRange.value.set(a.range, b.range)
    u.uGate.value.set(k, k / aspect)
    u.uStep.value = t
    this.trees.geometry.setDrawRange(0, low ? 42 : 84)

    renderer.render(this.world, lens)
    renderer.setClearColor(0x000000)
  }
  dispose() {
    for (const m of [this.stone, this.trees]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
