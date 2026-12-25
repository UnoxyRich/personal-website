import {
  BufferAttribute,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Texture,
  type Group,
  type IUniform,
} from 'three'
import { read, texture, releaseLight } from './geometry.ts'
import vertexShader from './glsl/acer.vert?raw'
import fragmentShader from './glsl/acer.frag?raw'
import focusDepth from './glsl/focus.glsl?raw'

interface Specimen {
  n: number
  count: number
  points: number
  uv: number
  normal: number
  matrices: number
  tints: number
  full: number
  low: number
  size: number
  budget: number
}

export async function loadSpecimens() {
  const [buffer, img] = await Promise.all([read('views/acer'), texture('views/veins')])
  const length = new DataView(buffer).getUint32(0, true)
  const offset = 4 + Math.ceil(length / 4) * 4
  const { version, shapes, totals } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, length)),
  ) as {
    version: number
    shapes: Specimen[]
    totals: { instances: number; before: number; after: number; low: number }
  }
  if (version !== 1) throw Error('Unknown maple geometry')
  const veins = new Texture(img)
  veins.flipY = !('close' in img)
  veins.needsUpdate = true
  const add = (group: Group, light: Record<string, IUniform>) => {
    const mat = new ShaderMaterial({
      vertexShader,
      fragmentShader: fragmentShader.replace('#include <focus>', focusDepth),
      uniforms: { ...light, uVeins: { value: veins } },
      side: DoubleSide,
    })
    for (const s of shapes) {
      const geo = new InstancedBufferGeometry()
      const attr = (name: string, values: Int16Array | Uint16Array | Int8Array, d: number) => {
        geo.setAttribute(name, new BufferAttribute(values, d, true))
      }
      attr('position', new Int16Array(buffer, offset + s.points, s.n * 3), 3)
      attr('normal', new Int8Array(buffer, offset + s.normal, s.n * 3), 3)
      attr('uv', new Uint16Array(buffer, offset + s.uv, s.n * 2), 2)
      const matrix = new InstancedInterleavedBuffer(
        new Float32Array(buffer, offset + s.matrices, s.count * 12),
        12,
      )
      const color = new InstancedInterleavedBuffer(new Uint8Array(buffer, offset + s.tints, s.count * 12), 12)
      for (let i = 0; i < 3; i++)
        geo.setAttribute('row' + i, new InterleavedBufferAttribute(matrix, 4, i * 4))
      for (let i = 0; i < 4; i++)
        geo.setAttribute('tint' + i, new InterleavedBufferAttribute(color, 3, i * 3, true))
      geo.userData.full = new BufferAttribute(new Uint16Array(buffer, offset + s.full, s.size), 1)
      geo.userData.low = new BufferAttribute(new Uint16Array(buffer, offset + s.low, s.budget), 1)
      geo.setIndex(geo.userData.full)
      geo.instanceCount = geo.userData.count = s.count
      const node = new Mesh(geo, mat)
      node.name = 'Acer · ' + group.children.length
      node.frustumCulled = false
      group.add(node)
    }
  }
  return {
    add,
    totals,
    dispose: () => {
      veins.dispose()
      releaseLight(img)
    },
  }
}
