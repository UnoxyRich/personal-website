import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  ColorManagement,
  DataTexture,
  DepthTexture,
  DoubleSide,
  FloatType,
  GLSL3,
  LessEqualCompare,
  LinearFilter,
  Matrix4,
  Mesh,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { Eye, PLATE, plateLens, reflect, SEAT, type Lens } from './eye.ts'
import { Film } from './film.ts'
import { Lantern } from './lantern.ts'
import { openFile, openJson, openPicture, type LanternHeader, type Picture, type SceneFile, type SetHeader, type Word } from './load.ts'
import { Flight, MOON, Trials } from './trials.ts'
import { readNetwork, type Network } from './network.ts'
import { Upscaler } from './upscale.ts'
import { meet, TABLE, WATER, Water } from './water.ts'
import { World, type Shared } from './world.ts'
import { glsl } from './glsl/index.ts'
import screenVertex from './glsl/screen.vert?raw'
import skyFragment from './glsl/sky.frag?raw'
import tableVertex from './glsl/table.vert?raw'
import tableFragment from './glsl/table.frag?raw'
import wordVertex from './glsl/word.vert?raw'
import wordFragment from './glsl/word.frag?raw'
import beamVertex from './glsl/beam.vert?raw'
import beamFragment from './glsl/beam.frag?raw'
import lakeVertex from './glsl/lake.vert?raw'
import lakeFragment from './glsl/lake.frag?raw'
import groundVertex from './glsl/ground.vert?raw'
import groundFragment from './glsl/ground.frag?raw'
import shaftVertex from './glsl/shaft.vert?raw'
import shaftFragment from './glsl/shaft.frag?raw'

ColorManagement.enabled = false

const LAKE = -2.9

// What each class of device draws. Samples are for dense and for ordinary screens. The
// original picture is projected onto whatever is drawn, so it stays complete from the seat.
export const LEVELS = [
  { name: 'light', leaves: 0.35, lanterns: 240, mirror: 0.24, samples: [0, 2] },
  { name: 'medium', leaves: 0.65, lanterns: 440, mirror: 0.32, samples: [2, 2] },
  { name: 'full', leaves: 1, lanterns: 668, mirror: 0.4, samples: [2, 4] },
] as const

export type Look = {
  lens: Lens
  near: number
  mask: number
  shell: number
  cutaway: number
  dark: number
  glow: number
  lines: number
  cull: number
  ridge: boolean
  rest: boolean
  open: number
  settle: number
  real: number
  wire: number
  flame: number
  // Moonlight, garden lamps, temple windows, lantern and room.
  lights: [number, number, number, number]
  evening: number
  spin: number
  focus: number
  focusing: number
  mirror: number
  // Quiet areas behind words: left, right, bottom, top.
  scrim: [number, number, number, number]
  // How far up the bottom one reaches, as a share of the screen.
  hush: number
  vignette: number
  rise: number
  fade: number
  beam: number
  shafts: number
  paint: number
  // Where the player is looking from. Null means the original seat.
  watch: { eye: Vector3; aim: Vector3 } | null
  ask: number
  trials: number
  crown: number
  dock: number
  lift: number
  // Draw a quarter of the pixels and let the network rebuild the frame.
  quarter: boolean
  fullShare: number
  loupe: { x: number; y: number; zoom: number; sparse: number; fill: number }
  // Everything left of this share of the screen shows the original render.
  split: number
}

export type Assets = {
  set: SceneFile<SetHeader>
  lantern: SceneFile<LanternHeader>
  word: Word
  pictures: Record<'room' | 'canopy' | 'hall' | 'horizon' | 'radiance' | 'washi' | 'well', Picture>
}

export async function loadAssets(progress: (share: number) => void): Promise<Assets> {
  const names = ['room', 'canopy', 'hall', 'horizon', 'radiance', 'washi', 'well'] as const
  let done = 0
  const total = names.length + 3
  const count = <T>(value: T) => {
    progress(++done / total)
    return value
  }
  const [set, lantern, word, ...pictures] = await Promise.all([
    openFile<SetHeader>('set.bin').then(count),
    openFile<LanternHeader>('lantern.bin').then(count),
    openJson<Word>('word.json').then(count),
    ...names.map((name) => openPicture(name + (name === 'washi' ? '.webp' : '.avif')).then(count)),
  ])
  return { set, lantern, word, pictures: Object.fromEntries(names.map((n, i) => [n, pictures[i]])) as Assets['pictures'] }
}

function picture(image: Picture, wrap = false, sizes = true) {
  const texture = new Texture(image as HTMLImageElement)
  texture.flipY = !('close' in image)
  texture.anisotropy = 4
  if (wrap) texture.wrapS = RepeatWrapping
  // Pictures that are never seen smaller do not need their smaller copies.
  if (!sizes) {
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
  }
  texture.needsUpdate = true
  return texture
}

export class Stage {
  readonly canvas: HTMLCanvasElement
  readonly renderer: WebGLRenderer
  readonly world: World
  readonly lantern: Lantern
  readonly trials: Trials
  readonly flight: Flight
  readonly eye = new Eye()
  readonly water = new Water()
  width = 1
  height = 1
  ratio = 1
  time = 0
  level: number = LEVELS.length - 1
  // Hold every leaf still. Used when frames are measured.
  still = 0
  readonly watcher = SEAT.clone()
  readonly watcherAim = new Vector3()
  // The part of the screen the last words need, as centre and radius from -1 to 1.
  keep: [number, number, number, number] = [0, 0, 0.5, 0.3]
  loupe: Look['loupe'] = { x: 0, y: 0, zoom: 1, sparse: 0, fill: 0 }
  private film = new Film()
  private upscaler: Upscaler | null = null
  private twin = new Eye()
  private scene = new Scene()
  private shared: Shared
  // Depth from the original seat, measured once, and from a player on the move.
  private seat: WebGLRenderTarget
  private deep: WebGLRenderTarget
  private player = new WebGLRenderTarget(1152, 768, { format: RedFormat })
  private blank = new DataTexture(new Uint8Array(4), 1, 1)
  private table: Mesh
  private word: Mesh
  private sky: Mesh
  private beam: Mesh
  private beamHome = new Matrix4().makeTranslation(-SEAT.x, -SEAT.y, -SEAT.z)
  private ground: Mesh
  private lake: Mesh
  private shafts: Mesh
  private seatEye = new Eye()
  private measured = false
  private watched = false
  private ray = new Vector3()
  private hit = new Vector2()
  private last = new Vector2(9, 9)

  constructor(host: HTMLElement, assets: Assets) {
    this.renderer = new WebGLRenderer({ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV
    this.renderer.autoClear = true
    this.renderer.setPixelRatio(1)
    this.canvas = this.renderer.domElement
    host.append(this.canvas)
    this.blank.needsUpdate = true
    const wide = Math.min(4096, this.renderer.capabilities.maxTextureSize)
    const map = (w: number, h: number) => {
      // Only the depth is used, so the colour takes as little room as possible.
      const target = new WebGLRenderTarget(w, h, { format: RedFormat })
      const depth = new DepthTexture(w, h, FloatType)
      depth.compareFunction = LessEqualCompare
      depth.minFilter = depth.magFilter = LinearFilter
      target.depthTexture = depth
      return target
    }
    this.seat = map(wide, Math.round(wide / PLATE.aspect))
    this.deep = map(wide / 2, Math.round((wide / 2) * (15 / 32)))
    this.player.depthTexture = new DepthTexture(1152, 768, FloatType)
    const { pictures } = assets
    this.shared = {
      uRoom: { value: picture(pictures.room) },
      uCanopy: { value: picture(pictures.canopy) },
      uHall: { value: picture(pictures.hall) },
      uHorizon: { value: picture(pictures.horizon, true, false) },
      uProbe: { value: picture(pictures.radiance, true) },
      uPaper: { value: picture(pictures.washi, true) },
      uWell: { value: picture(pictures.well) },
      uSeat: { value: null },
      uDeep: { value: null },
      uSeen: { value: this.blank },
      uStill: { value: 0 },
      uGrow: { value: 1 },
      uTime: { value: 0 },
      uMask: { value: 0 },
      uShell: { value: 0 },
      uCutaway: { value: 0 },
      uFlip: { value: 0 },
      uWatch: { value: new Matrix4() },
      uWatcher: { value: SEAT.clone() },
      uAsk: { value: 0 },
      uPaint: { value: 1 },
      uCull: { value: 0 },
      uGlow: { value: 1 },
      uLines: { value: 0 },
      uDark: { value: 0 },
      uPixel: { value: 1 },
      uSharp: { value: -0.4 },
      uDot: { value: 0.001 },
      uStray: { value: 0 },
      uStates: { value: this.tone(110, 120, 150) },
      uValley: { value: this.tone(24, 40, 62) },
      uShore: { value: this.tone(255, 255, 255) },
      uPlane: { value: WATER },
      uLights: { value: new Vector4(1, 1, 1, 1) },
      uEvening: { value: 0 },
      uVoid: { value: new Vector3(0.0165, 0.0265, 0.047) },
    }
    this.film.finish.uniforms.uRoom.value = this.shared.uRoom.value
    this.world = new World(assets.set, this.shared)
    this.lantern = new Lantern(assets.lantern, this.shared)
    this.trials = new Trials(assets.lantern, this.shared)
    this.flight = new Flight(assets.lantern, this.shared)
    this.sky = this.buildSky()
    this.table = this.buildTable()
    this.word = this.buildWord(assets.word)
    this.beam = this.buildBeam()
    this.ground = this.buildGround()
    this.lake = this.buildLake()
    this.shafts = this.buildShafts()
    this.scene.add(this.sky, this.world.seen, this.world.rest, this.world.ridge, this.lantern.group, this.table, this.word, this.beam, this.ground, this.lake, this.shafts, this.trials.mesh, this.flight.mesh)
  }

  private tone(r: number, g: number, b: number) {
    const texture = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
    texture.needsUpdate = true
    return texture
  }

  // Pictures and the network for later chapters. The page opens without waiting for them.
  // Each one waits for a moment when nothing moves.
  async finish(calm: () => Promise<void>) {
    const network = openJson<{ sizes: [number, number][]; data: string }>('pixels.json').then(async ({ sizes, data }) => {
      await calm()
      this.film.halve()
      await this.learn(readNetwork(sizes, data), calm)
    })
    const later = { uStates: 'states', uValley: 'valley', uShore: 'shore' }
    await Promise.all([
      network,
      ...Object.entries(later).map(async ([uniform, name]) => {
        const image = await openPicture(name + '.avif')
        await calm()
        const texture = picture(image, false, false)
        this.renderer.initTexture(texture)
        this.shared[uniform].value = texture
      }),
    ])
  }

  // The lake of the last chapter, two metres below the garden.
  private buildLake() {
    const geometry = new PlaneGeometry(900, 460).rotateX(-Math.PI / 2).translate(0, LAKE, -205)
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: lakeVertex,
        fragmentShader: glsl(lakeFragment),
        uniforms: { ...this.shared, uReflection: { value: this.film.glaze.texture }, uClear: { value: this.film.mirror.texture } },
        transparent: true,
      }),
    )
    mesh.frustumCulled = false
    mesh.renderOrder = 15
    mesh.visible = false
    return mesh
  }

  private buildSky() {
    const unproject = { value: new Matrix4() },
      moon = { value: new Vector3() }
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: screenVertex,
      fragmentShader: glsl(skyFragment),
      uniforms: { ...this.shared, uUnproject: unproject, uMoon: moon },
      depthWrite: false,
    })
    const mesh = new Mesh(new PlaneGeometry(2, 2), material)
    mesh.frustumCulled = false
    mesh.renderOrder = 10
    mesh.onBeforeRender = (_r, _s, camera) => {
      unproject.value.multiplyMatrices(camera.matrixWorld, (camera as Eye).projectionMatrixInverse)
      const at = moon.value.copy(MOON).multiplyScalar(300).add(this.ray.setFromMatrixPosition(camera.matrixWorld))
      const ahead = at.applyMatrix4(camera.matrixWorldInverse).z < 0
      at.applyMatrix4((camera as Eye).projectionMatrix)
      at.z = ahead ? this.width / this.height : 0
      material.uniformsNeedUpdate = true
    }
    return mesh
  }

  private buildGround() {
    const geometry = new PlaneGeometry(420, 420).rotateX(-Math.PI / 2).translate(0, -4.62, -40)
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: groundVertex,
        fragmentShader: glsl(groundFragment),
        uniforms: this.shared,
        transparent: true,
        depthWrite: false,
      }),
    )
    mesh.frustumCulled = false
    mesh.visible = false
    return mesh
  }

  // The scene fakes moonlight with spotlights above the trees. From outside you can
  // see them. Position, direction, half angle and length come from the Blender file.
  private buildShafts() {
    const lamps: [Vector3, Vector3, number, number][] = [
      [new Vector3(-2.666, 4.272, -8.39), new Vector3(0.2297, -0.5611, 0.7952), 0.0899, 7.2],
      [new Vector3(-3.793, 4.002, -6.6), new Vector3(0.395, -0.5897, 0.7045), 0.0803, 6.4],
      [new Vector3(-3.526, 4.065, -9.5), new Vector3(0.2303, -0.4986, 0.8357), 0.192, 7],
    ]
    const position: number[] = [],
      along: number[] = [],
      outward: number[] = []
    const around = 28,
      steps = 10
    for (const [from, aim, half, reach] of lamps) {
      const d = aim.clone().normalize()
      const s = new Vector3(0, 0, 1).cross(d).normalize(),
        u = d.clone().cross(s)
      const put = (i: number, j: number) => {
        const t = i / steps,
          a = (j / around) * Math.PI * 2
        const n = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a))
        const r = 0.03 + t * reach * Math.tan(half)
        const p = from.clone().addScaledVector(d, t * reach).addScaledVector(n, r)
        position.push(p.x, p.y, p.z)
        along.push(t)
        outward.push(n.x, n.y, n.z)
      }
      for (let i = 0; i < steps; i++)
        for (let j = 0; j < around; j++) put(i, j), put(i, j + 1), put(i + 1, j + 1), put(i, j), put(i + 1, j + 1), put(i + 1, j)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1))
    geometry.setAttribute('outward', new BufferAttribute(new Float32Array(outward), 3))
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: shaftVertex,
        fragmentShader: shaftFragment,
        uniforms: { uShafts: { value: 0 }, uTime: this.shared.uTime, uTint: { value: new Vector3(0.23, 0.37, 0.6) } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    mesh.frustumCulled = false
    mesh.renderOrder = 19
    mesh.visible = false
    return mesh
  }

  // The four sides of the player's view, as thin sheets of light.
  private buildBeam() {
    const reach = 15
    const x = 0.5 / PLATE.focal,
      top = (1 - PLATE.rise) / (PLATE.focal * PLATE.aspect),
      low = -PLATE.rise / (PLATE.focal * PLATE.aspect)
    const corner = [[-x, low], [x, low], [x, top], [-x, top]]
    const position: number[] = [],
      along: number[] = [],
      edge: number[] = []
    const steps = 24
    for (let side = 0; side < 4; side++) {
      const a = corner[side],
        b = corner[(side + 1) % 4]
      const put = (s: number, e: number) => {
        const d = 0.06 + reach * s * s
        position.push(SEAT.x + (a[0] + (b[0] - a[0]) * e) * d, SEAT.y + (a[1] + (b[1] - a[1]) * e) * d, SEAT.z - d)
        along.push(s)
        edge.push(e)
      }
      for (let i = 0; i < steps; i++) {
        const s = i / steps,
          t = (i + 1) / steps
        put(s, 0), put(s, 1), put(t, 1), put(s, 0), put(t, 1), put(t, 0)
      }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1))
    geometry.setAttribute('edge', new BufferAttribute(new Float32Array(edge), 1))
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: beamVertex,
        fragmentShader: beamFragment,
        uniforms: { uBeam: { value: 0 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    )
    mesh.frustumCulled = false
    mesh.renderOrder = 20
    mesh.visible = false
    return mesh
  }

  private buildTable() {
    const { left, right, far, near } = TABLE
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([left, WATER, near, right, WATER, near, right, WATER, far, left, WATER, far]), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: tableVertex,
        fragmentShader: glsl(tableFragment),
        uniforms: {
          ...this.shared,
          uReflection: { value: this.film.glaze.texture },
          uEcho: { value: this.blank },
          uWater: this.water.uniform,
          uMirror: { value: 1 },
        },
      }),
    )
    mesh.frustumCulled = false
    return mesh
  }

  private buildWord(word: Word) {
    const position: number[] = [],
      normal: number[] = [],
      letter: number[] = [],
      index: number[] = []
    word.letters.forEach((l, i) => {
      const base = position.length / 3
      position.push(...l.position)
      normal.push(...l.normal)
      for (let v = 0; v < l.position.length / 3; v++) letter.push(i)
      for (const v of l.index) index.push(base + v)
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
    geometry.setAttribute('letter', new BufferAttribute(new Float32Array(letter), 1))
    geometry.setIndex(index)
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: wordVertex,
        fragmentShader: wordFragment,
        side: DoubleSide,
        uniforms: {
          uAnchor: { value: new Vector4(SEAT.x, WATER, 2.735, 0.19) },
          uRise: { value: 1 },
          uDepth: { value: 1 },
          uWordGlow: { value: 1 },
          uFlip: this.shared.uFlip,
        },
      }),
    )
    mesh.frustumCulled = false
    mesh.userData.width = word.width
    return mesh
  }

  resize(width: number, height: number, ratio: number) {
    this.width = width
    this.height = height
    this.ratio = ratio
    // Even sizes, so a quarter resolution frame lines up exactly.
    const w = Math.max(2, 2 * Math.round((width * ratio) / 2)),
      h = Math.max(2, 2 * Math.round((height * ratio) / 2))
    this.renderer.setSize(w, h, false)
    // Dense screens need fewer samples for the same smooth edge.
    this.film.resize(w, h, LEVELS[this.level].samples[devicePixelRatio >= 1.4 ? 0 : 1])
    this.shared.uPixel.value = ratio
    // The name fills half of a wide screen and most of a narrow one.
    const aspect = width / height
    const across = Math.min(1, aspect / PLATE.aspect)
    const metres = ((SEAT.z - 2.735) / PLATE.focal) * across
    const share = aspect < 1 ? 0.84 : Math.min(0.62, 0.5 / across)
    const anchor = (this.word.material as ShaderMaterial).uniforms.uAnchor.value as Vector4
    anchor.w = (metres * share) / this.word.userData.width
    // Tall screens crop towards the lantern, and the name moves to their middle.
    const lens = plateLens(aspect)
    anchor.x = SEAT.x - (lens.shift[0] / (lens.focal / aspect)) * (SEAT.z - anchor.z)
  }

  // Depth of everything a camera can see, written into one of the two maps.
  private measure(camera: Eye, target: WebGLRenderTarget, under = false) {
    const { shared, renderer } = this
    const hidden = [this.sky, this.word, this.world.shell, this.beam, this.shafts, this.ground, this.lake, this.trials.mesh, this.flight.mesh]
    const shown = [this.world.rest, this.world.ridge, this.table, this.lantern.group]
    const before = [...hidden, ...shown].map((o) => o.visible)
    for (const o of hidden) o.visible = false
    for (const o of shown) o.visible = true
    if (under) this.table.visible = false
    // A walking player is measured in every frame, and the far hill costs more than it shows.
    if (target === this.player) this.world.ridge.visible = false
    const deep = shared.uDeep.value
    const keep = [shared.uSeat.value, shared.uSeen.value, shared.uCull.value, shared.uMask.value, shared.uAsk.value]
    shared.uSeat.value = shared.uDeep.value = null
    shared.uSeen.value = this.blank
    shared.uFlip.value = under ? 1 : 0
    shared.uMask.value = shared.uCull.value = shared.uAsk.value = 0
    shared.uStill.value = 1
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(this.scene, camera)
    ;[shared.uSeat.value, shared.uSeen.value, shared.uCull.value, shared.uMask.value, shared.uAsk.value] = keep
    shared.uDeep.value = deep
    shared.uFlip.value = 0
    shared.uStill.value = this.still
    ;[...hidden, ...shown].forEach((o, i) => (o.visible = before[i]))
  }

  private watch(look: Look) {
    const { shared, seatEye } = this
    if (!this.measured) {
      this.measured = true
      seatEye.position.copy(SEAT)
      seatEye.quaternion.identity()
      seatEye.updateMatrix()
      seatEye.updateMatrixWorld(true)
      seatEye.project(2 * PLATE.focal, 2 * PLATE.focal * PLATE.aspect, 0, 2 * PLATE.rise - 1, 0.3, 260)
      this.measure(seatEye, this.seat)
      // And from below, for everything the water reflects.
      seatEye.position.y = 2 * WATER - SEAT.y
      seatEye.updateMatrix()
      seatEye.updateMatrixWorld(true)
      seatEye.project(2, (2 * 32) / 15, 0, 2 * 0.052 - 1, 0.3, 260)
      this.measure(seatEye, this.deep, true)
      shared.uSeat.value = this.seat.depthTexture
      shared.uDeep.value = this.deep.depthTexture
    }
    // The view cone travels with the player.
    this.beam.matrixAutoUpdate = false
    if (look.watch && this.watched && this.watcher.equals(look.watch.eye) && this.watcherAim.equals(look.watch.aim)) {
      // Standing still, so the last measurement is still right.
    } else if (look.watch) {
      this.watched = true
      this.watcher.copy(look.watch.eye)
      this.watcherAim.copy(look.watch.aim)
      seatEye.set({ eye: look.watch.eye, aim: look.watch.aim, focal: 2.9, shift: [0, 0] }, 1.5, 0.3, 260)
      this.measure(seatEye, this.player)
      shared.uSeen.value = this.player.depthTexture
      shared.uWatch.value.multiplyMatrices(seatEye.projectionMatrix, seatEye.matrixWorldInverse)
      shared.uWatcher.value.copy(seatEye.position)
      this.beam.matrix.multiplyMatrices(seatEye.matrixWorld, this.beamHome)
    } else {
      this.watched = false
      this.watcher.copy(SEAT)
      shared.uWatcher.value.copy(SEAT)
      this.beam.matrix.identity()
    }
    this.beam.matrixWorldNeedsUpdate = true
  }

  get learned() {
    return this.upscaler !== null
  }

  private async learn(network: Network, calm: () => Promise<void>) {
    const upscaler = new Upscaler(network)
    await upscaler.warm(this.renderer, calm)
    this.upscaler = upscaler
  }

  // Compile every shader and upload every mesh before the page opens, at a tiny size, so
  // nothing has to happen in the middle of a scroll.
  async warm(looks: Look[]) {
    const { renderer, width, height, ratio } = this
    renderer.setRenderTarget(this.film.frame)
    await renderer.compileAsync(this.scene, this.eye)
    this.resize(48, 30, ratio)
    for (const look of looks) this.draw(look, 0)
    this.resize(width, height, ratio)
  }

  // Choose what to draw. Takes effect with the next resize.
  use(level: number) {
    const { leaves, lanterns, mirror } = LEVELS[level]
    this.level = level
    this.world.thin(leaves)
    this.shared.uGrow.value = Math.pow(leaves, -0.42)
    this.flight.show(lanterns)
    this.film.share = mirror
    this.measured = false
  }

  // Milliseconds the graphics card needs for one frame of the most demanding view.
  cost(looks: Look[], frames = 0) {
    const gl = this.renderer.getContext(),
      pixel = new Uint8Array(4)
    const run = (look: Look, frames: number) => {
      const begin = performance.now()
      for (let i = 0; i < frames; i++) this.draw(look, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      this.renderer.resetState()
      return (performance.now() - begin) / frames
    }
    // Slow cards get fewer test frames, so the wait stays short.
    const first = run(looks[0], 2)
    frames ||= first > 60 ? 1 : first > 25 ? 3 : 6
    return Math.max(...looks.map((look) => run(look, frames)))
  }

  // Main scene geometry from the seat, excluding effects and additional passes.
  get drawn() {
    return this.world.triangles.seen + this.world.leafTriangles + 9864
  }

  // Where one pixel of the enlarged frame sits on the page, counted from the point
  // the view dives into. Even steps are drawn pixels.
  pixel(dx: number, dy: number) {
    const { x, y, zoom } = this.loupe,
      { width: w, height: h } = this.film.frame
    const place = (centre: number, d: number) => centre + (2 * Math.floor(centre / 2) + d + 0.5 - centre) * zoom
    return { x: place((x * 0.5 + 0.5) * w, dx) / this.ratio, y: this.height - place((y * 0.5 + 0.5) * h, dy) / this.ratio }
  }

  // Pointer position from -1 to 1. Moving over the water leaves a wake.
  stir(x: number, y: number) {
    this.ray.set(x, y, 0.5).unproject(this.eye).sub(this.eye.position).normalize()
    if (!meet(this.eye.position, this.ray, this.hit)) return this.last.set(9, 9)
    const moved = this.hit.distanceTo(this.last)
    if (moved > 0.012 && moved < 1) this.water.touch(this.hit.x, this.hit.y, -Math.min(0.02, 0.0035 + moved * 0.075), 0.02)
    if (moved > 0.012) this.last.copy(this.hit)
  }

  draw(look: Look, seconds: number) {
    const { shared, renderer, film, eye, twin, lantern } = this
    this.time += seconds
    shared.uTime.value = this.time
    shared.uStill.value = this.still
    eye.set(look.lens, this.width / this.height, look.near)
    shared.uStray.value = Math.min(1, eye.position.distanceTo(SEAT) / 0.3)
    shared.uMask.value = look.mask
    shared.uDark.value = look.dark
    shared.uShell.value = look.shell
    shared.uCutaway.value = look.cutaway
    shared.uGlow.value = look.glow
    shared.uLines.value = look.lines
    shared.uCull.value = look.cull
    shared.uPaint.value = look.paint
    shared.uLights.value.set(...look.lights)
    shared.uEvening.value = look.evening
    this.watch(look)
    shared.uMask.value = look.mask
    shared.uAsk.value = look.ask
    const chart = this.trials.uniforms
    chart.uShown.value = look.trials
    chart.uCrown.value = look.crown
    chart.uDock.value = look.dock
    this.trials.mesh.visible = look.trials > 0
    this.flight.uniforms.uLift.value = look.lift
    this.flight.uniforms.uKeep.value.set(...this.keep)
    this.flight.mesh.visible = look.lift > 0
    this.world.rest.visible = look.rest
    this.world.ridge.visible = look.ridge
    const u = lantern.uniforms
    u.uOpen.value = look.open
    u.uSettle.value = look.settle
    u.uReal.value = look.real
    u.uWire.value = look.wire
    u.uFlame.value = look.flame
    u.uFocus.value = look.focus
    u.uFocusing.value = look.focusing
    lantern.turn.makeRotationY(look.spin)
    lantern.heavy.visible = look.settle < 1 && look.wire > 0
    lantern.light.visible = !lantern.heavy.visible
    lantern.group.visible = look.lift < 1
    ;(this.word.material as ShaderMaterial).uniforms.uRise.value = look.rise
    this.word.visible = look.rise > 0

    ;(this.beam.material as ShaderMaterial).uniforms.uBeam.value = look.beam
    this.beam.visible = this.shafts.visible = this.ground.visible = this.lake.visible = false
    ;(this.shafts.material as ShaderMaterial).uniforms.uShafts.value = look.shafts

    const aimAt = (target: WebGLRenderTarget) => {
      shared.uDot.value = 2 / (target.height * eye.projectionMatrix.elements[5])
      renderer.setRenderTarget(target)
    }
    // The table mirrors the garden. At the end the lake mirrors the whole valley.
    const lake = look.evening > 0,
      plane = lake ? LAKE : WATER
    // Deep in the pixels the water is far outside the picture.
    const mirror = look.mirror > 0 && eye.position.y > plane && look.loupe.zoom < 2.5
    ;(this.table.material as ShaderMaterial).uniforms.uMirror.value = mirror && !lake ? look.mirror : 0
    if (mirror) {
      if (!lake) this.water.run(renderer, film.flat, seconds)
      reflect(eye, twin, plane)
      shared.uPlane.value = plane
      const named = this.word.visible
      this.table.visible = this.world.shell.visible = this.word.visible = false
      shared.uFlip.value = 1
      // Seen from outside, the table is too small to show the hill or the unused parts.
      const { rest, ridge } = this.world,
        whole = lake || shared.uStray.value < 1
      const kept = [rest.visible, ridge.visible]
      if (!whole) rest.visible = ridge.visible = false
      aimAt(film.mirror)
      renderer.render(this.scene, twin)
      ;[rest.visible, ridge.visible] = kept
      film.polish(renderer, lake ? 0.013 : 0.0012 * look.lens.focal)
      const echo = (this.table.material as ShaderMaterial).uniforms.uEcho
      echo.value = named ? film.echo.texture : this.blank
      if (named) {
        this.word.visible = true
        const others = this.scene.children.filter((o) => o !== this.word && o.visible)
        for (const o of others) o.visible = false
        renderer.setRenderTarget(film.echo)
        renderer.setClearAlpha(0)
        renderer.clear()
        renderer.render(this.scene, twin)
        renderer.setClearAlpha(1)
        for (const o of others) o.visible = true
      }
      shared.uFlip.value = 0
      this.table.visible = this.world.shell.visible = true
    }
    this.beam.visible = look.beam > 0
    this.shafts.visible = look.shafts > 0
    this.ground.visible = look.dark > 0
    this.lake.visible = lake
    const { width: w, height: h } = film.frame
    let picture = film.frame
    const fullShare = look.quarter ? look.fullShare : 0
    if (!look.quarter || fullShare > 0) {
      aimAt(film.frame)
      renderer.render(this.scene, eye)
    }
    if (look.quarter) {
      film.halve()
      // Line every drawn pixel up with the first pixel of its two by two block.
      eye.projectionMatrix.elements[8] -= 1 / w
      eye.projectionMatrix.elements[9] -= 1 / h
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      shared.uPixel.value = this.ratio / 2
      shared.uSharp.value = -1.2
      aimAt(film.small)
      renderer.render(this.scene, eye)
      shared.uPixel.value = this.ratio
      shared.uSharp.value = -0.4
      if (this.upscaler) {
        // Close up, only a small part of the frame is on screen.
        const { zoom } = look.loupe,
          cx = (look.loupe.x * 0.5 + 0.5) * w,
          cy = (look.loupe.y * 0.5 + 0.5) * h
        const from = (c: number) => Math.max(0, Math.floor((c - c / zoom) / 2) - 14),
          to = (c: number, size: number) => Math.min(size / 2, Math.ceil((c + (size - c) / zoom) / 2) + 14)
        const x = from(cx),
          y = from(cy)
        this.upscaler.run(renderer, film.small.texture, w / 2, h / 2, film.rebuilt, 1, [x, y, to(cx, w) - x, to(cy, h) - y])
        picture = film.rebuilt
      } else picture = film.small
    }
    this.loupe = look.loupe
    const f = film.finish.uniforms
    f.uFullShare.value = fullShare
    f.uLoupe.value.set((look.loupe.x * 0.5 + 0.5) * w, (look.loupe.y * 0.5 + 0.5) * h, look.loupe.zoom, 0)
    f.uSparse.value = look.loupe.sparse
    f.uFill.value = look.loupe.fill
    f.uSplit.value = look.split * w
    {
      // From screen to the original picture, for the comparison.
      const { focal, shift } = look.lens,
        across = focal / (this.width / this.height)
      f.uPlate.value.set((2 * PLATE.focal) / across, (2 * PLATE.focal * PLATE.aspect) / focal, 0.5 - ((1 + shift[0]) * PLATE.focal) / across, PLATE.rise - ((1 + shift[1]) * PLATE.focal * PLATE.aspect) / focal)
    }
    // Cycles has already bloomed the garden. Only add light spill when we
    // introduce an emissive object or turn on the real-time lantern material.
    f.uSpill.value = 0.33 * Math.max(look.rise, look.real, look.evening)
    f.uTime.value = this.time
    f.uFade.value = look.fade
    f.uVignette.value = look.vignette
    f.uScrim.value.set(...look.scrim)
    f.uHush.value = look.hush
    film.develop(renderer, picture)
  }
}
