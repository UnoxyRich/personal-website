import {
  BufferAttribute,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
} from 'three'
import trace from './glsl/trace.glsl?raw'
import leafVert from './glsl/leaf.vert?raw'
import leafFrag from './glsl/leaf.frag?raw'
import type { Grove } from './space.ts'

type FoliageLight = {
  uLight: { value: number }
  uTime: { value: number }
  uDirect: { value: boolean }
  uLow: { value: boolean }
}
const radians = Math.PI / 180

// Seven tip directions and their relative lengths measured on the
// 60,108-triangle Vermilion 0001 mesh in 02.blend, in its own tangent frame.
const tips = [-120, -74, -41, -1, 33, 77, 114]
const length = [0.367, 0.649, 0.852, 1, 0.886, 0.694, 0.379]
const sinuses = [0.133, 0.194, 0.275, 0.32, 0.315, 0.262, 0.2, 0.113]
function maple(detail: number) {
  const points = [0, 0, 0]
  const veins = [0, 0]
  for (let i = 0; i < 7; i++) {
    const aim = tips[i]
    const left = i === 0 ? -146 : (tips[i - 1] + aim) * 0.5
    const right = i === 6 ? 142 : (tips[i + 1] + aim) * 0.5
    const radius = length[i]
    for (let j = 0; j < detail + (i === 6 ? 1 : 0); j++) {
      const a = (j / detail) * 2 - 1
      const distance = Math.abs(a)
      const side = a > 0 ? 1 : -1
      const u = (1 - distance) ** 1.24
      const h = sinuses[i + (a > 0 ? 1 : 0)]
      const r = h + (radius - h) * u
      const delta = ((a > 0 ? right : left) - aim) * radians
      const across =
        h * Math.sin(delta) * Math.pow(distance, 0.81) * (1 + 0.58 * Math.sin(Math.PI * distance))
      const theta = aim * radians
      const vein = 0.023 * Math.sin(0.85 * theta) * r - 0.092 * r * r + 0.095 * Math.abs(across)
      const serration = detail > 5 && j % 2 !== 0 ? 0.0055 * side : 0
      const width = across + serration
      points.push(
        r * Math.cos(theta) - width * Math.sin(theta),
        r * Math.sin(theta) + width * Math.cos(theta),
        vein,
      )
      veins.push(u, width)
    }
  }
  return { points, veins }
}
function evergreen() {
  const points = [0.5, 0, 0],
    veins = [0.5, 0]
  for (let i = 0; i <= 12; i++) {
    const angle = (Math.PI * i) / 6
    const x = 0.5 - 0.5 * Math.cos(angle),
      y = 0.34 * Math.sin(angle) * (0.79 + 0.21 * Math.sin(x * Math.PI))
    points.push(x, y, 0.108 * Math.abs(y) - 0.072 * x * x)
    veins.push(x, y)
  }
  return { points, veins }
}

export function addGrove(group: Group, plants: Grove[], light: FoliageLight, close = false, main = false) {
  for (const tree of plants) {
    const { kind, center, axes, rgb, count, scale } = tree
    const broad = kind === 'maple'
    const { points, veins } = broad ? maple(close ? 20 : 4) : evergreen()
    const geo = new InstancedBufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
    geo.setAttribute('rib', new BufferAttribute(new Float32Array(veins), 2))
    geo.setAttribute('root', new InstancedBufferAttribute(center, 3))
    geo.setAttribute('albedo', new InstancedBufferAttribute(rgb, 3, true))
    const axisA = new Int8Array(count * 3),
      axisB = new Int8Array(count * 3)
    for (let i = 0; i < count; i++)
      for (let j = 0; j < 3; j++) {
        axisA[i * 3 + j] = axes[i * 6 + j]
        axisB[i * 3 + j] = axes[i * 6 + 3 + j]
      }
    geo.setAttribute('midrib', new InstancedBufferAttribute(axisA, 3))
    geo.setAttribute('widthAxis', new InstancedBufferAttribute(axisB, 3))
    function topology(stride: number) {
      const f: number[] = []
      for (let i = 1; i < points.length / 3 - 1; i += stride) f.push(0, i, i + stride)
      return new BufferAttribute(new Uint16Array(f), 1)
    }
    geo.userData.full = topology(1)
    geo.userData.low = topology(close && broad ? 5 : 2)
    geo.userData.count = count
    geo.setIndex(light.uLow.value ? geo.userData.low : geo.userData.full)
    geo.instanceCount = count
    const material = new ShaderMaterial({
      uniforms: { ...light, uScale: { value: scale } },
      vertexShader: leafVert,
      fragmentShader: leafFrag.replace('#include <trace>', trace),
      defines: {
        ...(main ? { OPENING: 1 } : {}),
        ...(broad ? { MAPLE: 1 } : {}),
        ...(close ? { NEAR_LEAF: 1 } : {}),
      },
      side: DoubleSide,
    })
    const crown = new Mesh(geo, material)
    crown.frustumCulled = false
    crown.name = kind
    group.add(crown)
  }
}
export function leafBudget(trees: Group, low: boolean) {
  for (const node of trees.children) {
    const geometry = (node as Mesh).geometry
    if (geometry instanceof InstancedBufferGeometry) {
      geometry.setIndex(low ? geometry.userData.low : geometry.userData.full)
    }
  }
}
