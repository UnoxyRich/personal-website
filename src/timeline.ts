import { cubicBezier, eases } from 'animejs/easings'

export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export function ramp(a: number, b: number, value: number) {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// Sample the three curves from the same scroll coordinate. The eye moves
// forward first, rises through the open screen, then turns past the lantern.
const push = cubicBezier(0.28, 0.12, 0.425, 1)
const follow = cubicBezier(0.45, 0, 0.38, 1)
const sine = eases.inOutSine
export function score(p: number) {
  const arrival = sine(p)
  const travel = push(p)
  const lean = sine(clamp(p / 0.37))
  const swing = follow(clamp((p - 0.39) / 0.61))
  const rise = sine(clamp((p - 0.24) / 0.68))
  return {
    p,
    arrival,
    travel,
    copy: [1 - ramp(0.02, 0.19, p), ramp(0.686, 0.917, p)],
    distance: Math.pow(0.86, travel),
    yaw: -0.213 * lean + 0.751 * swing,
    pitch: -0.041 * lean + 0.257 * rise,
    bank: -0.016 * Math.sin(lean * Math.PI) + 0.023 * Math.sin(swing * Math.PI),
    targetY: -0.006 * arrival,
    close: 0,
  }
}
export type Frame = ReturnType<typeof score>

// A complete material inspection takes eleven seconds and needs no scroll.
// Allow time to read both surfaces between the two traveling sweeps.
export function finishAt(time: number) {
  const t = time % 11
  return 1 - ramp(1.9, 4.85, t) * (1 - ramp(6.7, 9.8, t))
}
