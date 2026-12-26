import type { PerspectiveCamera } from 'three'
import { eases } from 'animejs/easings'
import { clamp, ramp, mix } from '../timeline.ts'

export const shoulder = 0.205
export const traceAt = (q: number) => ramp(0.078, shoulder, q) * ramp(0.922, 1 - shoulder, q)
export const bodyAt = (q: number) => clamp((q - shoulder) / (1 - 2 * shoulder))
export const sweepAt = (q: number) => mix(ramp(0, 1, q), eases.inOutSine(q), 0.48)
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
