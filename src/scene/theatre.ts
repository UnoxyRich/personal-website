import {
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
  type Group,
} from 'three'
import type { Lantern, Library } from './geometry.ts'
import { courtyard, garden, globals, lantern, leafBudget, type Globals } from './world.ts'
import { Flight } from './flight.ts'
import { Mirror, surfaceUniforms, waves } from './mirror.ts'
import { lettering, Rail } from './opening.ts'
import { anchors, markers } from './labels.ts'
import { type Frame } from '../timeline.ts'
import postVertex from './glsl/post.vert?raw'
import glowShader from './glsl/glow.frag?raw'
import gradeShader from './glsl/post.frag?raw'
import openingShader from './glsl/opening.glsl?raw'

function buffer(depth = false) {
  const target = new WebGLRenderTarget(8, 8, {
    depthBuffer: depth,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  })
  if (depth) target.depthTexture = new DepthTexture(8, 8)
  return target
}

export class Theatre {
  private renderer = new WebGLRenderer({
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  private lens = new PerspectiveCamera(33, 1, 0.02, 80)
  private world = new Scene()
  private rail: Rail
  private uniforms: Globals
  private film = buffer(true)
  private parked = false
  private first = buffer()
  private second = buffer()
  private flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private frame = new Scene()
  private screen: Mesh<PlaneGeometry, ShaderMaterial>
  private bloom: ShaderMaterial
  private finish: ShaderMaterial
  private compact: boolean
  private width = 0
  private height = 0
  private portrait = false
  private trees: Group
  private optimizedMarkers: ReturnType<typeof anchors>
  private referenceMarkers?: ReturnType<typeof anchors>
  private annotate = markers(
    document.querySelector<SVGSVGElement>('.leaders')!,
    Array.from(document.querySelectorAll<HTMLElement>('[data-part]')),
  )
  private detail = 1
  private low: boolean
  private dirty = true
  private mirror: Mirror
  private slowFrames = 0
  private manualPower = false
  private asset: Group
  private reference?: Group
  private offset = 0
  private pointer = new Vector2(-2, -2)

  readonly flight: Flight
  constructor(container: HTMLElement, lib: Library, wake: () => void) {
    this.flight = new Flight(lib.lantern, lib.compact, wake)
    this.renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
      throw new Error(
        [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)]
          .filter(Boolean)
          .join('\n') || 'Unable to link a Koyo shader',
      )
    }
    if (
      this.renderer.extensions.has('EXT_color_buffer_float') ||
      this.renderer.extensions.has('EXT_color_buffer_half_float')
    ) {
      this.film.texture.type = HalfFloatType
      this.first.texture.type = HalfFloatType
      this.second.texture.type = HalfFloatType
    }
    this.compact = lib.compact
    this.low = lib.compact
    container.append(this.renderer.domElement)
    const u = (this.uniforms = globals(lib))
    this.rail = new Rail(lib.lantern.view)
    this.asset = lantern(lib.lantern, u)
    this.optimizedMarkers = anchors(lib.lantern)
    this.trees = garden(lib, u)
    this.world.add(courtyard(lib, u), this.trees, this.asset)
    this.power(this.low, false)
    const surface = surfaceUniforms(this.rail, this.pointer)
    this.mirror = new Mirror(this.world, u, surface)
    const word = lettering(document.querySelector('h1')!.textContent!)
    this.bloom = new ShaderMaterial({
      vertexShader: postVertex,
      fragmentShader: glowShader,
      depthTest: false,
      depthWrite: false,
      uniforms: { uSource: { value: this.film.texture }, uStep: { value: new Vector2() } },
    })
    this.finish = new ShaderMaterial({
      vertexShader: postVertex,
      fragmentShader: gradeShader.replace('#include <waterline>', waves(openingShader)),
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...u,
        uSource: { value: this.film.texture },
        uDepth: { value: this.film.depthTexture },
        uGlow: { value: this.second.texture },
        ...surface,
        uPortrait: { value: 0 },
        uText: { value: 0 },
        uIsolate: { value: false },
        uType: { value: word.texture },
        uInk: {
          value: new Vector2(
            word.width,
            (((word.height / word.width) * 640) / 2048) * lib.lantern.view.aspect,
          ),
        },
      },
    })
    this.screen = new Mesh(new PlaneGeometry(2, 2), this.finish)
    this.screen.frustumCulled = false
    this.frame.add(this.screen)
  }

  // The tour, the scene selector and the imported mesh comparison take
  // turns using one canvas. Short-lived inspections never allocate another
  // context or change the output resolution of the camera on return.
  lendCanvas(host: HTMLElement) {
    const renderer = this.renderer
    const parent = renderer.domElement.parentElement!
    host.append(renderer.domElement)
    renderer.setRenderTarget(null)
    return {
      renderer,
      washi: this.uniforms.uWashi,
      release: () => {
        renderer.setScissorTest(false)
        renderer.setClearColor(0x000000)
        parent.append(renderer.domElement)
        this.resize(parent.clientWidth, parent.clientHeight, matchMedia('(max-aspect-ratio: 11/10)').matches)
      },
    }
  }
  // The nine views share the existing WebGL context. Reuse the real
  // lantern set in tile 03, with the text and final grade turned off.
  gallery(host: HTMLElement) {
    const { renderer, release } = this.lendCanvas(host)
    const u = this.uniforms
    const eye = new PerspectiveCamera(0, 4272 / 2880, 0.02, 80)
    const rail = new Rail(this.rail.view)
    rail.resize(4272 / 2880, false)
    renderer.setScissorTest(true)
    const selected = u.uSelected.value
    u.uSelected.value = -1
    u.uDirect.value = true
    return {
      renderer,
      original: (frame: Frame, x: number, y: number, wire: boolean) => {
        u.uArrival.value = 0
        u.uLight.value = wire ? 0 : 1
        u.uMacro.value = 0
        rail.place(eye, frame, 0, x * 1.75, y * 1.75)
        const frameValues = this.rail.frame.clone()
        const titleValues = this.rail.title.clone()
        this.rail.frame.copy(rail.frame)
        this.rail.title.copy(rail.title)
        this.mirror.render(renderer, this.world, eye)
        renderer.setRenderTarget(null)
        renderer.render(this.world, eye)
        this.rail.frame.copy(frameValues)
        this.rail.title.copy(titleValues)
      },
      release: () => {
        u.uSelected.value = selected
        u.uDirect.value = false
        release()
      },
    }
  }
  compare(original?: Lantern) {
    if (original && !this.reference) {
      this.reference = lantern(original, this.uniforms)
      this.referenceMarkers = anchors(original)
      this.world.add(this.reference)
    }
    if (this.reference) this.reference.visible = !!original
    this.asset.visible = !original
  }
  orbit(radians: number) {
    this.offset = radians
  }
  hitsLamp(x: number, y: number) {
    const { lamp, lampRadii } = this.rail
    const dx = (x - lamp.x) / Math.max(lampRadii.x, 22 / this.width)
    const dy = (1 - y - lamp.y) / Math.max(lampRadii.y, 22 / this.height)
    return dx * dx + dy * dy < 1
  }
  ripple(x: number, y: number) {
    const uv = this.rail.frame
    this.pointer.set(uv.x + uv.z * x, uv.y + uv.w * (1 - y))
  }
  power(low: boolean, manual = true) {
    this.manualPower = manual
    this.low = low
    this.uniforms.uLow.value = low
    leafBudget(this.trees, low)
    const samples = this.compact || low ? 0 : 4
    if (this.film.samples !== samples) this.film.dispose()
    this.film.samples = samples
    if (manual) this.detail = 1
    this.slowFrames = 0
    if (this.width) this.resize(this.width, this.height, this.portrait)
  }
  get budget() {
    const { width, height } = this.renderer.domElement
    return { low: this.low, width, height }
  }
  select(part: number) {
    this.uniforms.uSelected.value = part
  }
  measure(seconds: number) {
    if (this.detail < 0.7) return false
    this.slowFrames = Math.max(0, this.slowFrames + (seconds > 0.03 ? 1 : -2))
    if (this.slowFrames < 44) return false
    this.slowFrames = 0
    // A resolution drop helps fill-rate limits. Persistent misses can
    // also be vertex-bound, so step down to the actual low-detail
    // leaf indices. Preserve a visitor's explicit quality choice.
    if (!this.low && !this.manualPower && this.detail < 1) {
      this.power(true, false)
      return true
    }
    this.detail *= 0.81
    this.film.samples = 0
    this.resize(this.width, this.height, this.portrait)
    return true
  }
  resize(width: number, height: number, portrait: boolean) {
    if (!width || !height) return
    this.width = width
    this.height = height
    this.portrait = portrait
    this.rail.resize(width / height, portrait, height)
    this.dirty = true
    const budget = this.low ? 921600 : this.compact ? 1520000 : 3220000
    const ratio =
      this.detail * Math.min(Math.max(1.3, devicePixelRatio), 2, Math.sqrt(budget / (width * height)))
    const w = Math.max(1, Math.floor(width * ratio)),
      h = Math.max(1, Math.floor(height * ratio))
    this.uniforms.uRatio.value = ratio
    this.renderer.setSize(w, h, false)
    this.film.setSize(w, h)
    this.mirror.resize(w, h)
    this.first.setSize(Math.ceil(w / 5), Math.ceil(h / 5))
    this.second.setSize(this.first.width, this.first.height)
    this.finish.uniforms.uSize.value.set(w, h)
    this.finish.uniforms.uPortrait.value = Number(portrait)
  }
  draw(
    f: Frame,
    light: number,
    time: number,
    mouseX: number,
    mouseY: number,
    headline: number,
    position: number,
    x: number,
    y: number,
  ) {
    // The multisampled, half-float film and its depth attachment are
    // only needed near the first lamp. Free them on the garden route.
    if (position >= 2.48 && !this.parked) {
      this.parked = true
      this.film.dispose()
      this.first.dispose()
      this.second.dispose()
    } else if (position < 2.21 && this.parked) {
      this.parked = false
      this.renderer.initRenderTarget(this.film)
    }
    this.flight.prime(this.renderer, position)
    const original = (target: WebGLRenderTarget | null, solo?: WebGLRenderTarget) => {
      const piece = this.reference?.visible ? this.reference : this.asset
      if (solo) piece.visible = false
      this.drawLamp(f, light, time, mouseX, mouseY, headline, target, !solo || target !== null)
      if (solo) {
        const renderer = this.renderer
        piece.visible = true
        // Run the same lens and glow as the inspection. Switching to
        // an ungraded material at the start of a morph changes exposure.
        renderer.setRenderTarget(this.film)
        renderer.setClearColor(0, 0)
        renderer.render(piece, this.lens)
        renderer.setClearColor(0, 1)
        this.develop(solo, true)
      }
      return { camera: this.lens, distance: this.lens.position.length() }
    }
    if (position > 1)
      this.flight.draw(this.renderer, { position, time, pointerX: x, pointerY: y, light }, original)
    else original(null)
  }
  private drawLamp(
    f: Frame,
    light: number,
    time: number,
    mouseX: number,
    mouseY: number,
    headline: number,
    output: WebGLRenderTarget | null,
    drawRoom: boolean,
  ) {
    const u = this.uniforms
    u.uTime.value = time
    u.uLight.value = light
    u.uName.value = headline
    u.uArrival.value = f.arrival
    u.uMacro.value = f.close
    this.rail.place(this.lens, f, this.offset, mouseX, mouseY)
    this.finish.uniforms.uText.value = f.copy[1]
    if (f.copy[1] > 0) {
      this.annotate(
        this.lens,
        u.uSelected.value,
        this.dirty || f.copy[1] < 1,
        this.reference?.visible ? this.referenceMarkers! : this.optimizedMarkers,
      )
      this.dirty = false
    }
    if (!drawRoom) return
    const renderer = this.renderer
    this.mirror.render(renderer, this.world, this.lens)
    renderer.setRenderTarget(this.film)
    renderer.render(this.world, this.lens)
    this.develop(output, false)
  }
  private develop(output: WebGLRenderTarget | null, isolate: boolean) {
    const renderer = this.renderer
    this.finish.uniforms.uIsolate.value = isolate
    this.screen.material = this.bloom
    this.bloom.uniforms.uSource.value = this.film.texture
    this.bloom.uniforms.uStep.value.set(1.34 / this.first.width, 0)
    renderer.setRenderTarget(this.first)
    renderer.render(this.frame, this.flat)
    this.bloom.uniforms.uSource.value = this.first.texture
    this.bloom.uniforms.uStep.value.set(0, 1.34 / this.first.height)
    renderer.setRenderTarget(this.second)
    renderer.render(this.frame, this.flat)
    this.screen.material = this.finish
    renderer.setRenderTarget(output)
    renderer.render(this.frame, this.flat)
  }
}
