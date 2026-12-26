import type { PerspectiveCamera } from 'three'
import { eases } from 'animejs/easings'
import { clamp, ramp, mix } from '../timeline.ts'

// A readable window around each view. The camera still moves for every
// pixel inside it. The boundaries only control pigment and captions.
export const caption = 0.098
export const shoulder = 0.21
export const traceAt = (q: number) => ramp(caption, shoulder, Math.min(q, 1 - q))
export const bodyAt = (q: number) => clamp((q - shoulder) / (1 - 2 * shoulder))
// Integrate a short ramp at each end. Keep the speed close to constant
// across the centre so equal wheel deltas produce similar changes in form.
export function sweepAt(q: number) {
  const wing = 0.14
  const d = Math.min(q, 1 - q)
  const distance = (d < wing ? (0.5 * d * d) / wing : d - 0.5 * wing) / (1 - wing)
  return mix(q < 0.5 ? distance : 1 - distance, eases.inOutSine(q), 0.12)
}
export const fieldOfView = (aspect: number) => mix(0.863, 1.26, ramp(0.46, 1.85, aspect))
export const spanOf = (step: number, aspect: number) => {
  const wide = [0.478, 0.49, 0.46, 0.425, 0.425, 0.49, 0.447, 0.467, 0.49]
  return mix(0.535, wide[step], ramp(0.45, 1.6, aspect))
}

// Start the actual pan while colour drains from the surfaces. Hand the
// rotation to the common camera through the middle of the arc. Every
// authored perspective and distance is preserved.
export function lead(eye: PerspectiveCamera, d: number) {
  const yaw = 0.029 * Math.sin(2 * Math.PI * d)
  if (yaw === 0) return
  eye.rotateY(-Math.atan((2 * yaw) / eye.projectionMatrix.elements[0]))
  eye.updateMatrixWorld()
}
