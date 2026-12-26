import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { mix } from './math.ts'

// The original picture: a 39.8 mm lens on a 4,272 x 2,880 frame.
export const SEAT = new Vector3(-0.798, -0.288, 4.78)
export const PLATE = { focal: 1.1048688888549805, aspect: 4272 / 2880, rise: 0.5312983 }

export type Lens = {
  eye: Vector3
  aim: Vector3
  // One over the tangent of half the vertical angle.
  focal: number
  // Where the aim point sits on screen, in half widths and heights from the centre.
  shift: [number, number]
}

// Crop the original frame to fill any screen. Tall screens keep the lantern in view.
export function plateLens(aspect: number) {
  const w = Math.min(1, aspect / PLATE.aspect),
    h = Math.min(1, PLATE.aspect / aspect)
  const lamp = 0.5 + (PLATE.focal * 0.798) / 4.78
  const x = Math.max(0.5 - 0.5 * w, lamp - 0.8 * w),
    y = (1 - 1725 / 2880) * (1 - h)
  return {
    focal: (2 * PLATE.focal * PLATE.aspect) / h,
    shift: [(2 * (0.5 - x)) / w - 1, (2 * (PLATE.rise - y)) / h - 1] as [number, number],
  }
}

const up = new Vector3(0, 1, 0)
const look = new Matrix4()

export class Eye extends PerspectiveCamera {
  constructor() {
    super()
    this.matrixAutoUpdate = false
  }
  set({ eye, aim, focal, shift }: Lens, aspect: number, near: number, far = 420) {
    this.position.copy(eye)
    look.lookAt(eye, aim, up)
    this.quaternion.setFromRotationMatrix(look)
    this.updateMatrix()
    this.updateMatrixWorld(true)
    this.project(focal / aspect, focal, shift[0], shift[1], near, far)
  }
  project(x: number, y: number, sx: number, sy: number, near: number, far: number) {
    // prettier-ignore
    this.projectionMatrix.set(
      x, 0, -sx, 0,
      0, y, -sy, 0,
      0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
      0, 0, -1, 0,
    )
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert()
  }
}

const flip = new Matrix4()
// The camera's twin below the water. Reflecting the whole basis keeps roll and shift.
export function reflect(from: Eye, to: Eye, plane: number) {
  flip.makeScale(1, -1, 1).setPosition(0, 2 * plane, 0)
  to.projectionMatrix.copy(from.projectionMatrix)
  to.projectionMatrixInverse.copy(from.projectionMatrixInverse)
  to.matrixWorld.multiplyMatrices(flip, from.matrixWorld)
  to.matrixWorldInverse.copy(to.matrixWorld).invert()
  to.matrixWorldAutoUpdate = false
  to.position.setFromMatrixPosition(to.matrixWorld)
}

export const blend = (a: [number, number], b: [number, number], t: number): [number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
