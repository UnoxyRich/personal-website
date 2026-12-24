import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix, ramp } from '../timeline.ts'

// Film coordinates (from the top left) and optical depth, in metres in the
// source .blend. A camera can arrive on the light, then turn to the eaves.
export type Aim = [number, number, number]
type CameraMark = {
  in: Aim
  out: Aim
  frame: [number, number]
  orbit: number
  pull: number
}
export const cameras: Record<string, CameraMark> = {
  '07': { in: [0.2, 0.36, 8.7], out: [0.668, 0.317, 26.56], frame: [0.24, 0.414], orbit: 1, pull: 0.49 },
  '05': { in: [0.514, 0.525, 32.77], out: [0.64, 0.44, 20.4], frame: [0.51, 0.42], orbit: 1, pull: 0.19 },
  '06': { in: [0.59, 0.49, 12.9], out: [0.608, 0.79, 11.89], frame: [0.59, 0.674], orbit: -1, pull: 0.24 },
  '01': { in: [0.312, 0.808, 3.875], out: [0.57, 0.48, 4.29], frame: [0.393, 0.607], orbit: -1, pull: 0.39 },
  '04': { in: [0.55, 0.44, 11.45], out: [0.555, 0.524, 13.8], frame: [0.535, 0.475], orbit: 1, pull: 0.14 },
  '02': { in: [0.34, 0.43, 3.05], out: [0.62, 0.34, 2.91], frame: [0.4, 0.488], orbit: 1, pull: 0.27 },
  '08': { in: [0.43, 0.53, 27.23], out: [0.672, 0.472, 26.3], frame: [0.54, 0.49], orbit: -1, pull: 0.31 },
  '09': { in: [0.659, 0.431, 6.58], out: [0.47, 0.682, 6.99], frame: [0.65, 0.43], orbit: 1, pull: 0.32 },
}
export type Motion = { aspect: number; phase: number; x: number; y: number; time: number }
const axis = new Euler(0, 0, 0, 'YXZ')
const focus = new Vector3()
const fitted = new Vector3()
const aim = new Vector3()
const ray = new Vector3()
const registered = new Quaternion()

// The crest and the square paper lamp reappear in two Blender files.
// Record the same feature in both cameras, then register it in space as
// the eye moves past. Move the camera on all three axes, leaving its lens
// and the actual meshes fixed. The shared interval also runs in reverse.
const match: Record<string, [number, number, number]> = {
  '07': [1, 0.862, 0.487],
  '05': [-1, 0.991, 0.487],
  '06': [1, 0.615, 0.589],
  '01': [-1, 0.983, 0.589],
}

// Constant focal length for the whole shot. Translate the eye along its
// local axes, then orbit that physical point about a feature in the room.
export function travel(eye: PerspectiveCamera, id: string, bounds: number[], m: Motion) {
  const mark = cameras[id]
  const [l, r, b, t] = bounds
  const w = r - l,
    h = t - b,
    imageAspect = w / h
  const { phase, x, y, time, aspect } = m
  const gate = 0.923
  const wide = gate * Math.min(1, aspect / imageAspect)
  const high = gate * Math.min(1, imageAspect / aspect)
  const portrait = ramp(1.09, 0.49, aspect)
  const desired =
    id === '01'
      ? mix(mark.frame[0], 0.32, portrait)
      : id === '07'
        ? mix(mark.frame[0], 0.205, portrait)
        : mark.frame[0]
  const u0 = clamp((desired - 0.5 * wide) / (1 - wide)) * (1 - wide)
  const v0 = clamp((mark.frame[1] - 0.5 * high) / (1 - high)) * (1 - high)
  const near = 0.027
  eye.projectionMatrix.makePerspective(
    (l + u0 * w) * near,
    (l + (u0 + wide) * w) * near,
    (t - v0 * h) * near,
    (t - (v0 + high) * h) * near,
    near,
    950,
  )
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()

  const landing = id === '07' ? ramp(0.025, 0.478, -phase) : ramp(-0.015, 0.73, -phase)
  const leaving = ramp(0.015, 0.8, phase)
  const change = id === '07' ? ramp(-0.139, 0.64, phase) : ramp(-0.53, 0.55, phase)
  const u = mix(mark.in[0], mark.out[0], change)
  const v = mix(mark.in[1], mark.out[1], change)
  const distance = mix(mark.in[2], mark.out[2], change)
  const anchorX = l + w * u,
    anchorY = t - h * v
  focus.set(distance * anchorX, distance * anchorY, -distance)
  const centered = landing * (id === '07' || id === '01' ? 0.94 : 0.43) + leaving * 0.38
  const drift = Math.sin(time * 0.43) * 0.088
  const reach = 0.969 - mark.pull * landing - 0.184 * leaving - 0.009 * Math.sin(time * 0.58)
  const spin = mark.orbit * (leaving - landing)
  const pan = x + drift
  const pivotX = mix(anchorX, l + w * (u0 + wide * 0.5), centered) - w * wide * 0.017 * pan
  const pivotY = mix(anchorY, t - h * (v0 + high * 0.475), centered) + h * high * 0.011 * y
  axis.set(
    h * (0.051 * y + 0.063 * spin + 0.009 * Math.sin(time * 0.42)),
    w * (0.098 * pan + 0.134 * spin),
    0.028 * spin + 0.003 * pan,
  )
  eye.quaternion.setFromEuler(axis)
  eye.position
    .set(-pivotX, -pivotY, 1)
    .multiplyScalar(distance * reach)
    .applyQuaternion(eye.quaternion)
    .add(focus)
  let focusDistance = distance * reach
  const pair = match[id]
  if (pair) {
    const [direction, ratio, level] = pair
    const f = direction * phase
    const weight = ramp(0.037, 0.472, f)
    if (weight > 0) {
      const [a, b, c] = direction > 0 ? mark.out : mark.in
      const uvX = 0.536 + (id === '06' || id === '01' ? 1 : -1) * (f - 0.5) * direction * 0.26 + 0.014 * x
      const uvY = level + 0.018 * y
      const z = c * (ratio - 0.19 * (f - 0.5) * direction)
      ray.set(l + w * (u0 + wide * uvX), t - h * (v0 + high * uvY), -1)
      aim.set((l + w * a) * c, (t - h * b) * c, -c)
      if (id === '07' || id === '05') {
        // Pan from inside the veranda. Sliding the eye all the way to
        // the crest's X/Y would cut through the right post and eaves.
        // Solve the rail/crest separation in camera space as well. This
        // keeps the top rail continuous even on a tall phone crop.
        const railDepth = id === '07' ? 9.91 : 11.57
        const railHeight = id === '07' ? -0.44 : -0.57
        const railScale = 1 / (railDepth + z - c)
        const gap = (0.304 - 0.03 * direction * (f - 0.5)) * h * high
        const cameraY = (gap + railHeight * railScale - aim.y / z) / (railScale - 1 / z)
        fitted.set(0.16 + 0.43 * pan, Math.max(-0.65, Math.min(0.9, cameraY)) - 0.095 * y, z - c)
        aim.sub(fitted).normalize()
        registered.setFromUnitVectors(ray.normalize(), aim)
        eye.quaternion.slerp(registered, weight)
      } else {
        fitted.copy(ray).multiplyScalar(-z).applyQuaternion(eye.quaternion).add(aim)
      }
      eye.position.lerp(fitted, weight)
      focusDistance = mix(focusDistance, z, weight)
    }
  }
  eye.updateMatrixWorld()
  return focusDistance
}
