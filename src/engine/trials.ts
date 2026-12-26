import { BufferAttribute, BufferGeometry, DoubleSide, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import type { LanternHeader, SceneFile } from './load.ts'
import type { Shared } from './world.ts'
import vertex from './glsl/trials.vert?raw'
import fragment from './glsl/trials.frag?raw'
import flightVertex from './glsl/flight.vert?raw'
import flightFragment from './glsl/flight.frag?raw'

// The search for one chain link, drawn with the shapes it actually tried. Height is
// the number of outline pixels that changed, so lower is better.
export class Trials {
  readonly mesh: Mesh
  readonly best: number
  readonly loss: number[]
  readonly plain: number
  readonly uniforms: Shared
  readonly origin = new Vector3(0.36, 0.02, 0.06)
  readonly gap = 0.0225
  readonly scale = 0.00142

  constructor(file: SceneFile<LanternHeader>, shared: Shared) {
    const { trials } = file.header
    this.loss = trials.loss
    this.plain = trials.plain
    this.best = trials.loss.indexOf(Math.min(...trials.loss))
    const points = new Uint16Array(file.vertices(trials.vertices)),
      index = file.triangles(trials.index)
    const total = trials.loss.length * index.length
    const place = new Uint16Array(total * 4),
      trial = new Uint8Array(total)
    let o = 0
    trials.loss.forEach((_, i) => {
      for (const v of index) {
        const at = (i * trials.each + v) * 4
        for (let k = 0; k < 4; k++) place[4 * o + k] = points[at + k]
        trial[o++] = i
      }
    })
    const geometry = new BufferGeometry()
    const position = new BufferAttribute(place, 4)
    geometry.setAttribute('position', position)
    geometry.setAttribute('place', position)
    geometry.setAttribute('trial', new BufferAttribute(trial, 1))
    // Work around the centre of the link so it can turn on the spot.
    const middle = trials.low.map((l, k) => l + trials.step[k] * 32767.5)
    this.uniforms = {
      ...shared,
      uLow: { value: new Vector3(...trials.low.map((l, k) => l - middle[k])) },
      uStep: { value: new Vector3(...trials.step) },
      uLoss: { value: trials.loss.map((l) => l - trials.loss[this.best]) },
      uShown: { value: 0 },
      uChart: { value: new Vector4(...this.origin.toArray(), 1.7) },
      uSpan: { value: new Vector2(this.gap, this.scale) },
      uBest: { value: this.best },
      uDock: { value: 0 },
      uCrown: { value: 0 },
      uHome: { value: new Vector3(...middle) },
    }
    // Losses are scaled in the shader. Heat uses the same units.
    this.uniforms.uLoss.value = this.uniforms.uLoss.value.map((v: number) => v)
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms, side: DoubleSide }),
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  at(trial: number, loss: number, out: Vector3) {
    return out.set(this.origin.x + trial * this.gap, this.origin.y + (loss - this.loss[this.best]) * this.scale, this.origin.z)
  }
}

// Lanterns for the last scene. Each costs a few hundred triangles.
export class Flight {
  readonly mesh: Mesh
  readonly uniforms: Shared
  constructor(file: SceneFile<LanternHeader>, shared: Shared, count = 340) {
    const { far } = file.header
    const geometry = new InstancedBufferGeometry()
    const place = new BufferAttribute(new Uint16Array(file.vertices(far.vertices)), 4)
    geometry.setAttribute('position', place)
    geometry.setAttribute('place', place)
    geometry.setIndex(new BufferAttribute(Uint16Array.from(file.triangles(far.index)), 1))
    const berth = new Float32Array(count * 4),
      drift = new Float32Array(count * 4)
    const random = (i: number, k: number) => {
      const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
      return x - Math.floor(x)
    }
    for (let i = 0; i < count; i++) {
      // More of them far away, so the near ones stay calm and readable.
      const depth = 3 + 62 * Math.pow(random(i, 0), 1.25)
      const side = (random(i, 1) - 0.5) * (5 + depth * 1.35)
      const up = 0.9 + random(i, 2) * (2.2 + depth * 0.5)
      berth.set([side - 0.8, up, 3.5 - depth, random(i, 3)], i * 4)
      drift.set([0.06 + 0.012 * depth, 0.08 + 0.01 * depth, 0.05, random(i, 4)], i * 4)
    }
    geometry.setAttribute('berth', new InstancedBufferAttribute(berth, 4))
    geometry.setAttribute('drift', new InstancedBufferAttribute(drift, 4))
    geometry.instanceCount = count
    this.uniforms = { ...shared, uLow: { value: new Vector3(...far.low) }, uStep: { value: new Vector3(...far.step) }, uLift: { value: 0 } }
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({ glslVersion: GLSL3, vertexShader: flightVertex, fragmentShader: flightFragment, uniforms: this.uniforms, side: DoubleSide }),
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
}
