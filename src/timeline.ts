export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export function ramp(a: number, b: number, value: number) {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// The gallery and every point of the scroll route use the wide eye.
// Only an explicit choice in Results can open the labelled model.
export function openingFrame(inspection = false) {
  return {
    inspection,
    copy: inspection ? [0, 1] : [1, 0],
    distance: 0.86,
    yaw: 0.538,
    pitch: 0.216,
    targetY: -0.006,
    close: 0,
  }
}
export type Frame = ReturnType<typeof openingFrame>

// A complete material inspection takes eleven seconds and needs no scroll.
// Allow time to study each surface between the material changes.
export function finishAt(time: number) {
  const t = time % 11
  return 1 - ramp(1.9, 4.85, t) * (1 - ramp(6.7, 9.8, t))
}
