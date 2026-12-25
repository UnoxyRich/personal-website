import {
  type WebGLRenderer,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix3,
  Mesh,
  PerspectiveCamera,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  Vector4,
  Vector3,
  CustomBlending,
  ZeroFactor,
  OneFactor,
  SrcAlphaFactor,
  OneMinusSrcAlphaFactor,
} from 'three'
import { read, texture, releaseLight, type LightSource } from './geometry.ts'
import { ramp } from '../timeline.ts'
import { unpackSpace } from './space.ts'
import { leafTurn, travel, type Motion } from './garden-rail.ts'
import { loadSpecimens } from './specimens.ts'
import { addGrove, leafBudget } from './canopy.ts'
import nightfall from './glsl/nightfall.glsl?raw'
import patina from './glsl/patina.glsl?raw'
import focusDepth from './glsl/focus.glsl?raw'
import wireFragment from './glsl/wire.frag?raw'
import steamVertex from './glsl/steam.vert?raw'
import steamFragment from './glsl/steam.frag?raw'
import vertexShader from './glsl/structure.vert?raw'
import fragmentShader from './glsl/structure.frag?raw'

type Quality = 'preview' | 'compact' | 'large'
const folder = (quality: Quality) => (quality === 'large' ? '' : quality + '/')

export async function loadView(id: string, quality: Quality = 'preview') {
  const room = id !== '02' && id !== '08'
  const maps = (quality: Quality) => {
    const path = 'views/' + folder(quality)
    return Promise.all([
      texture(path + id),
      room ? texture(path + id + '-room') : null,
      texture(path + id + '-light'),
    ])
  }
  const [data, environment, start, specimens] = await Promise.all([
    read('views/' + id).then(unpackSpace),
    texture('views/' + id + '-sky'),
    maps(quality),
    id === '02' ? loadSpecimens() : null,
  ])
  const { frame, shapes, plants, subject } = data
  if (!subject) throw Error('Missing subject data for ' + id)
  const atlas = {
    uCenter: { value: new Vector4(...subject.center, subject.span) },
    uBasis: { value: subject.axes.map((basis) => new Matrix3().fromArray(basis.flat())) },
  }
  const hero = shapes.find((s) => s.name === subject.name)
  if (!hero) throw Error('Missing mesh for ' + subject.name)
  const group = new Group()
  const lines = new Group()
  const light = {
    uTime: { value: 0 },
    uLight: { value: 1 },
    uLow: { value: false },
    uDirect: { value: true },
    uFocus: { value: 1 },
  }
  const image = (img: LightSource | null) => {
    const tex = new Texture(img)
    if (img) {
      tex.flipY = !('close' in img)
      tex.needsUpdate = true
    }
    return tex
  }
  const images = start.map((img) => ({ value: image(img) }))
  const env = { value: image(environment) }
  const scheduled = [env, ...images]
  const primed = new WeakSet<Texture>()
  const materials = new Map<string, ShaderMaterial>()
  const geometries: BufferGeometry[] = []
  const material = (name: string, flags: string[], bounds: number[], map: { value: Texture }) => {
    if (!materials.has(name))
      materials.set(
        name,
        new ShaderMaterial({
          vertexShader,
          fragmentShader: fragmentShader
            .replace('#include <focus>', focusDepth)
            .replace('#include <nightfall>', nightfall)
            .replace('#include <patina>', patina),
          side: DoubleSide,
          uniforms: {
            ...light,
            ...(name === 'focal' ? atlas : {}),
            uFrame: { value: new Vector4().fromArray(bounds) },
            uMap: map,
          },
          defines: {
            ...Object.fromEntries(flags.map((key) => [key, 1])),
            ...(id === '09' ? { NIGHTFALL: 1 } : {}),
          },
        }),
      )
    return materials.get(name)!
  }
  // The sky probe contains the distant valley only. It has no translational
  // parallax. Every railing, roof, canopy and lamp in front is solid geometry.
  const dome = new SphereGeometry(385, 32, 18)
  const sky = new Mesh(dome, material('sky', ['VAULT'], data.sky, env))
  group.add(sky)
  // Preserve the circle of confusion stored in the opaque pass's alpha.
  const translucent = {
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    forceSinglePass: true,
  } as const
  const mist = { value: 1 }
  const wire = new ShaderMaterial({
    ...translucent,
    wireframe: true,
    uniforms: { uAmount: { value: 1 } },
    vertexShader:
      'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=.0000027*gl_Position.w;}',
    fragmentShader: wireFragment,
  })
  let before = 0,
    after = 0
  for (const { name, position, index, input, layer } of shapes) {
    before += input ?? 0
    after += index.length / 3
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(position, 3))
    geo.setIndex(new BufferAttribute(index, 1))
    geometries.push(geo)
    if (name === 'steam') {
      geo.computeVertexNormals()
      const wisp = new ShaderMaterial({
        ...translucent,
        uniforms: { uTime: light.uTime, uLight: light.uLight, uMist: mist },
        vertexShader: steamVertex,
        fragmentShader: steamFragment,
      })
      materials.set(name, wisp)
      group.add(new Mesh(geo, wisp))
      continue
    }
    const kind =
      name === subject.name
        ? 'focal'
        : layer === 'garden'
          ? name === 'spray'
            ? 'green'
            : 'bark'
          : layer === 'room' && room
            ? 'room'
            : 'object'
    const flags =
      kind === 'focal'
        ? ['FOCAL', 'MODEL_' + id]
        : kind === 'bark'
          ? ['BARK']
          : kind === 'green'
            ? ['GREEN']
            : []
    const map = kind === 'focal' ? 2 : kind === 'room' ? 1 : 0
    const bounds = kind === 'room' ? data.room : frame
    const mesh = new Mesh(geo, material(kind, flags, bounds, images[map]))
    mesh.name = name
    group.add(mesh)
    const outline = new Mesh(geo, wire)
    outline.name = name + '-wire'
    lines.add(outline)
  }
  const focal = group.getObjectByName(subject.name)!
  const outline = lines.getObjectByName(subject.name + '-wire')!
  // Keep the inspection lines in the same transform and visibility pass
  // when the user starts a move with Wireframe selected.
  focal.add(outline)
  const pivotPoint = new Vector3(...subject.center)
  const trees = new Group()
  if (specimens) specimens.add(trees, { ...light, uIrradiance: images[0] })
  else {
    const canopyLight = {
      ...light,
      uIllumination: images[0],
      uBounds: { value: new Vector4().fromArray(frame) },
    }
    addGrove(trees, plants, canopyLight, id)
  }
  group.add(trees, lines)
  const camera = new PerspectiveCamera()
  const garden = new PerspectiveCamera()
  const angle = (frame[1] - frame[0]) / (frame[3] - frame[2])
  const size = shapes[0].position
  const z: number[] = []
  for (let i = 2; i < size.length; i += 3) if (size[i] < 0) z.push(-size[i])
  z.sort((a, b) => a - b)
  const pivot = z[Math.floor(0.45 * z.length)]
  function upload(imgs: (LightSource | null)[]) {
    images.forEach((m, i) => {
      if (!imgs[i] || m.value.image === imgs[i]) return
      if (m.value.image !== start[i]) releaseLight(m.value.image as LightSource)
      m.value.dispose()
      m.value = image(imgs[i])
    })
  }
  let version = 0
  function surface(visible: number, low: boolean, time: number, direct: boolean) {
    lines.visible = outline.visible = visible > 0.002
    wire.uniforms.uAmount.value = visible
    light.uLight.value = 1 - visible
    light.uTime.value = time
    light.uDirect.value = direct
    if (low !== light.uLow.value) {
      light.uLow.value = low
      leafBudget(trees, low)
    }
    sky.position.copy(camera.position)
  }
  return {
    group,
    subject,
    focal,
    garden,
    shapes,
    frame,
    camera,
    angle,
    pivot,
    before,
    after,
    plants,
    foliage: specimens && {
      before: specimens.totals.before + (hero.input ?? 0),
      after: specimens.totals.after + hero.index.length / 3,
      low: specimens.totals.low + hero.index.length / 3,
    },
    prime(renderer: WebGLRenderer) {
      for (const map of scheduled) {
        if (!map.value.image || primed.has(map.value)) continue
        renderer.initTexture(map.value)
        primed.add(map.value)
        return true
      }
      return false
    },
    separate(enabled: boolean) {
      focal.visible = !enabled
    },
    isolate(enabled: boolean) {
      light.uDirect.value = enabled
    },
    place(motion: Motion, diagnostic: number, low: boolean, split: boolean) {
      const distance = travel(camera, id, frame, subject, motion)
      mist.value = 1 - ramp(0.028, 0.137, Math.abs(motion.phase))
      if (id === '08') {
        focal.rotation.z = leafTurn(id, motion.phase)
        focal.position.copy(pivotPoint).applyQuaternion(focal.quaternion).negate().add(pivotPoint)
        focal.updateMatrixWorld()
      }
      surface(diagnostic, low, motion.time, false)
      light.uFocus.value = split ? travel(garden, id, frame, subject, motion, true) : distance
      if (split) sky.position.copy(garden.position)
      return distance
    },
    async focus(low = false) {
      const ticket = ++version
      const imgs = await maps(low ? 'compact' : 'large')
      if (ticket === version) upload(imgs)
      else imgs.forEach(releaseLight)
    },
    blur() {
      version++
      upload(start)
    },
    move(x: number, y: number, mesh: boolean, thumbnail = false, time = 0) {
      mist.value = 1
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
      surface(Number(mesh), thumbnail, time, true)
    },
    dispose() {
      version++
      const sources = new Set([...start, environment, ...images.map((m) => m.value.image as LightSource)])
      sources.forEach(releaseLight)
      for (const m of [...images, env]) m.value.dispose()
      for (const geo of [...geometries, dome]) geo.dispose()
      for (const mat of [...materials.values(), wire]) mat.dispose()
      specimens?.dispose()
      const shaders = new Set<ShaderMaterial>()
      for (const tree of trees.children) {
        const obj = tree as Mesh<BufferGeometry, ShaderMaterial>
        obj.geometry.dispose()
        shaders.add(obj.material)
      }
      for (const shader of shaders) shader.dispose()
    },
  }
}
export type GalleryView = Awaited<ReturnType<typeof loadView>>
