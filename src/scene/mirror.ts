import {
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from 'three'
import mirror from './glsl/mirror.frag?raw'
import ripples from './glsl/ripples.glsl?raw'
import type { Rail } from './opening.ts'
import type { Globals } from './world.ts'

const y = -0.453
const farEdge = 2.6995
const reflect = new Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * y, 0)

export function surfaceUniforms(rail: Rail, pointer: Vector2) {
  return {
    uFrame: { value: rail.frame },
    uTitle: { value: rail.title },
    uPointer: { value: pointer },
    uSize: { value: new Vector2() },
  }
}

export function waves(shader: string) {
  return shader.replace('#include <waves>', ripples)
}

// Render what the physical tabletop sees. Left-multiplication reflects
// the eye, its full basis (including roll) and the off-axis frustum.
export function reflectEye(eye: PerspectiveCamera, virtual: PerspectiveCamera) {
  virtual.matrixWorldAutoUpdate = false
  virtual.projectionMatrix.copy(eye.projectionMatrix)
  virtual.projectionMatrixInverse.copy(eye.projectionMatrixInverse)
  virtual.matrixWorld.multiplyMatrices(reflect, eye.matrixWorld)
  virtual.matrixWorldInverse.multiplyMatrices(eye.matrixWorldInverse, reflect)
  virtual.position.setFromMatrixPosition(virtual.matrixWorld)
}

export class Mirror {
  private lens = new PerspectiveCamera()
  private bounce = new WebGLRenderTarget(8, 8)
  private surface: Mesh<PlaneGeometry, ShaderMaterial>

  constructor(world: Scene, u: Globals, surface: ReturnType<typeof surfaceUniforms>) {
    this.surface = new Mesh(
      new PlaneGeometry(1.727, 2.011),
      new ShaderMaterial({
        uniforms: {
          ...surface,
          uDirect: u.uDirect,
          uTime: u.uTime,
          uReflection: { value: this.bounce.texture },
        },
        vertexShader: `
       varying vec4 clip;
       void main(){
         clip=projectionMatrix*modelViewMatrix*vec4(position,1.);
         gl_Position=clip;
       }
      `,
        fragmentShader: waves(mirror),
      }),
    )
    this.surface.name = 'Zataku · polished surface'
    this.surface.position.set(-0.798, y, farEdge + 2.011 / 2)
    this.surface.rotation.x = -Math.PI / 2
    world.add(this.surface)
  }

  resize(w: number, h: number) {
    this.bounce.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
  }

  render(renderer: WebGLRenderer, world: Scene, eye: PerspectiveCamera) {
    this.surface.visible = false
    if (eye.position.z <= farEdge) return
    reflectEye(eye, this.lens)
    renderer.setRenderTarget(this.bounce)
    renderer.render(world, this.lens)
    this.surface.visible = true
  }
}
