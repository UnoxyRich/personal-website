import { eases } from 'animejs/easings'
import { clamp, ramp, mix } from '../timeline.ts'

export const shoulder = 0.154
export const traceAt = (q: number) => ramp(0.001, shoulder, q) * ramp(0.999, 1 - shoulder, q)
export const bodyAt = (q: number) => clamp((q - shoulder) / (1 - 2 * shoulder))
export const sweepAt = (q: number) => mix(ramp(0, 1, q), eases.inOutSine(q), 0.48)
export const fieldOfView = (aspect: number) => mix(0.863, 1.26, ramp(0.46, 1.85, aspect))
export const spanOf = (step: number, aspect: number) => {
  const wide = [0.478, 0.49, 0.46, 0.425, 0.425, 0.49, 0.447, 0.467, 0.49]
  return mix(0.535, wide[step], ramp(0.45, 1.6, aspect))
}
