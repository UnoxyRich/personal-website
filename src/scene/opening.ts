import { CanvasTexture, PerspectiveCamera, Vector2, Vector3, Vector4 } from 'three'
import { clamp, type Frame } from '../timeline.ts'
import type { View } from './geometry.ts'

// In the original 4272 × 2880 frame the waterline is 1,725 pixels below the top.
const water = 1 - 1725 / 2880

// Both the title and its reflection sample the very same live type mask.
export function lettering(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 640
  const ctx = canvas.getContext('2d')!
  ctx.font = '500 492px Cormorant, serif'
  ctx.letterSpacing = '15px'
  const label = text.toUpperCase()
  const bounds = ctx.measureText(label)
  const left = bounds.actualBoundingBoxLeft
  const width = bounds.actualBoundingBoxRight + left
  const height = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent
  ctx.fillStyle = '#fff'
  ctx.fillText(
    label,
    (canvas.width - width) / 2 + left,
    (canvas.height - height) / 2 + bounds.actualBoundingBoxAscent,
  )
  return { texture: new CanvasTexture(canvas), width: width / canvas.width, height: height / canvas.height }
}

export class Rail {
  private original = new Vector3()
  private target = new Vector3()
  private projection = new Vector3()
  readonly view: View
  private center = new Vector2()
  private scale = new Vector2()
  private anchor = new Vector2()
  private origin = new Vector2()
  // The responsive frame only depends on the viewport. It is never
  // animated or used to scale a background.
  frame = new Vector4()
  title = new Vector4()
  aspect = 1
  portrait = false
  private tight = 0
  constructor(view: View) {
    this.view = view
    this.original.fromArray(view.camera)
    this.anchor.set(
      0.5 - (view.focal * this.original.x) / this.original.z,
      0.5 - view.aspect * (view.shift + (view.focal * this.original.y) / this.original.z),
    )
  }
  resize(aspect: number, portrait: boolean, height = 900) {
    this.portrait = portrait
    this.tight = clamp(Math.max((aspect - 0.46) * 9, (785 - height) / 140))
    this.aspect = aspect
    const w = Math.min(1, aspect / this.view.aspect)
    const h = Math.min(1, this.view.aspect / aspect)
    this.scale.set(w, h)
    this.origin.set(Math.max(0.5 - 0.5 * w, this.anchor.x - 0.813 * w), water * (1 - h))
    this.frame.set(this.origin.x, this.origin.y, w, h)
  }
  place(lens: PerspectiveCamera, f: Frame, azimuth: number, mouseX: number, mouseY: number) {
    const { view, original, portrait, aspect, scale, origin, anchor } = this
    const { inspection, close } = f
    const yaw =
      Math.atan2(original.x, original.z) + (inspection ? f.yaw + azimuth + 0.145 * mouseX : 0.019 * mouseX)
    const pitch =
      Math.asin(original.y / original.length()) + (inspection ? f.pitch + 0.074 * mouseY : 0.008 * mouseY)
    const fov0 = 2 * Math.atan((0.5 * scale.y) / (view.focal * view.aspect))
    const framing = portrait
      ? Math.max(0.69, 0.391 / aspect) * (1 + 0.19 * close)
      : 0.321 * Math.max(1, 1.35 / aspect) * (1 + 0.14 * close)
    const fov = inspection ? 2 * Math.atan(framing / 0.86) : fov0
    const distance = inspection ? f.distance : original.length()
    lens.fov = (fov * 180) / Math.PI
    lens.aspect = aspect
    this.target.set(0, inspection ? f.targetY - (portrait ? (0.082 + 0.012 * this.tight) * close : 0) : 0, 0)
    lens.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance)
      .add(this.target)
    if (inspection) lens.lookAt(this.target)
    else lens.quaternion.identity()
    lens.clearViewOffset()
    lens.updateMatrixWorld()
    this.projection.copy(this.target).project(lens)
    const x0 = (anchor.x - origin.x) / scale.x,
      y0 = (anchor.y - origin.y) / scale.y
    if (inspection) this.center.set(portrait ? 0.5 : 0.536, portrait ? 0.717 : 0.489)
    else this.center.set(x0, y0)
    const offsetX = 0.5 + 0.5 * this.projection.x - this.center.x
    const offsetY = this.center.y - 0.5 - 0.5 * this.projection.y
    lens.setViewOffset(
      10000 * aspect,
      10000,
      10000 * aspect * offsetX,
      10000 * offsetY,
      10000 * aspect,
      10000,
    )

    // The far edge of the lacquered table determines the baseline
    // of both the headline and its reflection as the camera rises.
    this.projection.set(-0.798, -0.453, 2.6995).project(lens)
    const surface = origin.y + scale.y * (0.5 + 0.5 * this.projection.y)
    const titleWidth = Math.min(portrait ? 0.7 : 0.319, 0.43 / aspect)
    this.title.set(origin.x + scale.x * 0.5, surface, scale.x * titleWidth, scale.y * 0.016)
  }
}
