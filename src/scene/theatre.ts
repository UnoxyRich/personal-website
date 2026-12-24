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
import { courtyard, globals, lantern, type Globals } from './world.ts'
import { lettering, Rail } from './opening.ts'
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
  private first = buffer()
  private second = buffer()
  private flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private frame = new Scene()
  private screen: Mesh<PlaneGeometry, ShaderMaterial>
  private bloom: ShaderMaterial
  private finish: ShaderMaterial
  private compact = matchMedia('(pointer: coarse)').matches || navigator.hardwareConcurrency <= 4
  private width = 0
  private height = 0
  private portrait = false
  private detail = 1
  private warmed = false
  private slowFrames = 0
  private asset: Group
  private reference?: Group
  private offset = 0
  private pointer = new Vector2(-2, -2)

  constructor(container: HTMLElement, lib: Library) {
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
    this.film.samples = this.compact ? 0 : 4
    container.append(this.renderer.domElement)
    const u = (this.uniforms = globals(lib))
    this.rail = new Rail(lib.lantern.view)
    this.asset = lantern(lib.lantern, u)
    this.world.add(courtyard(lib, u), this.asset)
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
      fragmentShader: gradeShader.replace('#include <waterline>', openingShader),
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...u,
        uSource: { value: this.film.texture },
        uDepth: { value: this.film.depthTexture },
        uGlow: { value: this.second.texture },
        uSize: { value: new Vector2() },
        uPortrait: { value: 0 },
        uText: { value: 0 },
        uPointer: { value: this.pointer },
        uCrop: { value: this.rail.crop },
        uTitle: { value: this.rail.title },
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

  compare(original?: Lantern) {
    if (original && !this.reference) {
      this.reference = lantern(original, this.uniforms)
      this.world.add(this.reference)
    }
    if (this.reference) this.reference.visible = !!original
    this.asset.visible = !original
  }
  orbit(radians: number) {
    this.offset = radians
  }
  hitsLamp(x: number, y: number) {
    const uv = this.rail.crop
    const dx = (uv.x + uv.z * x - 0.68446) / Math.max(0.038, (uv.z * 22) / this.width)
    const dy = (uv.y + uv.w * (1 - y) - 0.633) / Math.max(0.084, (uv.w * 22) / this.height)
    return dx * dx + dy * dy < 1
  }
  ripple(x: number, y: number) {
    const uv = this.rail.crop
    this.pointer.set(uv.x + uv.z * x, uv.y + uv.w * (1 - y))
  }
  measure(seconds: number) {
    if (this.detail < 0.7) return
    this.slowFrames = Math.max(0, this.slowFrames + (seconds > 0.03 ? 1 : -2))
    if (this.slowFrames < 44) return
    this.slowFrames = 0
    this.detail *= 0.81
    this.film.samples = 0
    this.resize(this.width, this.height, this.portrait)
  }
  resize(width: number, height: number, portrait: boolean) {
    if (!width || !height) return
    this.width = width
    this.height = height
    this.portrait = portrait
    this.rail.resize(width / height, portrait, height)
    const budget = this.compact ? 1520000 : 3220000
    const ratio =
      this.detail * Math.min(Math.max(1.3, devicePixelRatio), 2, Math.sqrt(budget / (width * height)))
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio)
    this.uniforms.uRatio.value = ratio
    this.renderer.setSize(w, h, false)
    this.film.setSize(w, h)
    this.first.setSize(Math.ceil(w / 5), Math.ceil(h / 5))
    this.second.setSize(this.first.width, this.first.height)
    this.finish.uniforms.uSize.value.set(w, h)
    this.finish.uniforms.uPortrait.value = Number(portrait)
  }
  draw(f: Frame, light: number, time: number, mouseX: number, mouseY: number, headline: number) {
    const u = this.uniforms
    u.uTime.value = time
    u.uLight.value = light
    u.uOpening.value = f.opening * light
    u.uName.value = headline
    u.uArrival.value = f.arrival
    u.uMacro.value = f.close
    this.rail.place(this.lens, f, this.offset, mouseX, mouseY)
    this.finish.uniforms.uText.value = Math.max(f.copy[1], f.copy[2], f.copy[3], f.copy[4])
    const renderer = this.renderer
    // Warm the real passes once, then skip drawing the scene underneath
    // a fully opaque opening. Water and reflected type continue to move.
    if (this.warmed && u.uOpening.value === 1 && u.uName.value === 1) {
      renderer.render(this.frame, this.flat)
      return
    }
    renderer.setRenderTarget(this.film)
    renderer.render(this.world, this.lens)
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
    renderer.setRenderTarget(null)
    renderer.render(this.frame, this.flat)
    this.warmed = true
  }
}
