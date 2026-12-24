import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  PerspectiveCamera,
  ShaderMaterial,
  Texture,
  Vector3,
  Vector4,
} from 'three'
import { read, texture } from './geometry.ts'
import { unpackSpace } from './space.ts'

type ViewHeader = {
  frame: number[]
  background: number[]
  cols: number
  rows: number
  shapes: { input: number; size: number }[]
  near: number
}
function geometry(position: Float32Array, index: Uint16Array) {
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new BufferAttribute(position, 3))
  mesh.setIndex(new BufferAttribute(index, 1))
  return mesh
}

// Reconstruct the rear surfaces after the foreground was hidden in Cycles.
function relief({ cols, rows, background: bounds, near }: ViewHeader, depth: Uint16Array) {
  const p = new Float32Array(cols * rows * 3)
  const index = new Uint16Array((cols - 1) * (rows - 1) * 6)
  const direction = new Vector3()
  let k = 0
  for (let i = 0; i < depth.length; i++) {
    const x = i % cols,
      y = Math.floor(i / cols)
    const u = (x + 0.5) / cols,
      v = (y + 0.5) / rows
    direction
      .set(bounds[0] + u * (bounds[1] - bounds[0]), bounds[2] + v * (bounds[3] - bounds[2]), -1)
      .setLength((near * 65535) / depth[i])
      .toArray(p, 3 * i)
    if (x && y) {
      const a = i - cols - 1
      index.set([a, a + 1, i - 1, i - 1, a + 1, i], k)
      k += 6
    }
  }
  return geometry(p, index)
}

function paint(image: HTMLImageElement, frustum: number[], rear = false) {
  const map = new Texture(image)
  map.needsUpdate = true
  const material = new ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uFrame: { value: new Vector4().fromArray(frustum) },
      uMesh: { value: 0 },
      uRear: { value: rear },
    },
    vertexShader: `
      varying vec3 original;
      void main(){
        original=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec4 uFrame;
      uniform bool uRear;
      uniform float uMesh;
      varying vec3 original;
      void main(){
        vec2 st=(original.xy/max(.0001,-original.z)-uFrame.xz)/(uFrame.yw-uFrame.xz);
        vec3 rgb=texture2D(uMap,st,-.34).rgb;
        if(!uRear && (min(st.x,st.y)<-.015||max(st.x,st.y)>1.015))discard;
        float luma=dot(rgb,vec3(.26,.62,.12));
        vec3 grey=vec3(.56,.75,.88)*luma*(uRear?.44:.3);
        gl_FragColor=vec4(mix(rgb,grey,uMesh),1.);
      }`,
    side: DoubleSide,
  })
  return material
}

export async function loadView(id: string) {
  const [data, light, back] = await Promise.all([
    read('views/' + id),
    texture('views/preview/' + id),
    texture('views/preview/' + id + '-back'),
  ])
  const len = new DataView(data).getUint32(0, true)
  const meta: ViewHeader = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, len)))
  const before = meta.shapes.reduce((s, m) => s + m.input, 0)
  const after = meta.shapes.reduce((s, m) => s + m.size / 3, 0)
  const { cols, rows, frame } = meta
  const depth = new Uint16Array(data, 4 + Math.ceil(len / 4) * 4, cols * rows)
  const group = new Group()
  const painted = paint(light, frame)
  const far = paint(back, meta.background, true)
  const base = relief(meta, depth)
  group.add(new Mesh(base, far))
  const wire = new ShaderMaterial({
    side: DoubleSide,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    vertexShader:
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=.00001*gl_Position.w;}',
    fragmentShader: 'void main(){gl_FragColor=vec4(.87,.896,.943,.55);}',
  })
  const lines = new Group()
  const shapes = unpackSpace(data).shapes
  const geometries = shapes.map(({ name, position, index }) => {
    const geo = geometry(position, index)
    const object = new Mesh(geo, painted)
    object.name = name
    group.add(object)
    lines.add(new Mesh(geo, wire))
    return geo
  })
  group.add(lines)
  const anchor = geometries[0].attributes.position
  const distances = Array.from({ length: anchor.count }, (_, i) => -anchor.getZ(i))
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
  const pivot = distances[Math.floor(0.45 * distances.length)]
  const camera = new PerspectiveCamera()
  const angle = (frame[1] - frame[0]) / (frame[3] - frame[2])
  const materials = [painted, far]
  const thumbnail = [light, back]
  const upload = (imgs: HTMLImageElement[]) => {
    materials.forEach((m, i) => {
      const map: Texture = m.uniforms.uMap.value
      if (map.image === imgs[i]) return
      map.dispose()
      const upgraded = new Texture(imgs[i])
      upgraded.needsUpdate = true
      m.uniforms.uMap.value = upgraded
    })
  }
  let version = 0
  return {
    group,
    camera,
    angle,
    pivot,
    before,
    after,
    async focus() {
      const ticket = ++version
      const imgs = await Promise.all([texture('views/' + id), texture('views/' + id + '-back')])
      if (ticket === version) upload(imgs)
    },
    blur() {
      version++
      upload(thumbnail)
    },
    move(x: number, y: number, mesh: boolean) {
      lines.visible = mesh
      painted.uniforms.uMesh.value = far.uniforms.uMesh.value = Number(mesh)
      const shift = pivot * (frame[1] - frame[0])
      camera.position.set(x * shift * 0.068, y * shift * 0.036, -pivot * 0.032)
      camera.lookAt(0, 0, -pivot)
      camera.projectionMatrix.makePerspective(
        frame[0] * 0.0239,
        frame[1] * 0.0239,
        frame[3] * 0.0239,
        frame[2] * 0.0239,
        0.025,
        950,
      )
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    },
    dispose() {
      version++
      for (const geo of [base, ...geometries]) geo.dispose()
      for (const material of [painted, far]) material.uniforms.uMap.value.dispose()
      for (const material of [painted, far, wire]) material.dispose()
    },
  }
}
export type GalleryView = Awaited<ReturnType<typeof loadView>>
