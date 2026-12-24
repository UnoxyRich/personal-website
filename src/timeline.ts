// Four inspections of the same physical object on a reversible camera rail.
export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const mix = (from: number, to: number, t: number) => from + (to - from) * t
export function ramp(a: number, b: number, value: number) {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const stops = [0.22, 0.46, 0.71, 1] as const
export const labels = ['Assembly', 'Topology', 'Precision', 'Scale'] as const

export function score(p: number) {
  const at = (a: number, b: number) => ramp(a, b, p)
  const hold = (a: number, b: number, c: number, d: number) => at(a, b) * (1 - at(c, d))
  const copy = [
    1 - at(0.012, 0.076),
    hold(0.125, 0.191, 0.264, 0.333),
    hold(0.351, 0.418, 0.505, 0.57),
    hold(0.591, 0.666, 0.756, 0.821),
    at(0.864, 0.96),
  ]
  const subject = p < 0.11 ? -1 : p < 0.34 ? 0 : p < 0.584 ? 1 : p < 0.852 ? 2 : 3
  const light = 1 - hold(0.26, 0.425, 0.516, 0.73)
  const opening = 1 - at(0.06, 0.172)
  const arrival = at(0.043, 0.22)
  const second = at(0.22, 0.46),
    third = at(0.46, 0.71),
    last = at(0.71, 1)
  const zoom = at(0, 0.22)
  return {
    p,
    copy,
    subject,
    light,
    opening,
    arrival,
    distance: Math.pow(0.897, second) * Math.pow(0.628, third) * Math.pow(1.82, last),
    zoom,
    yaw: 0.47 * arrival + 1.58 * second + 1.88 * third + (2 * Math.PI - 3.93) * last,
    pitch: -0.059 + 0.216 * arrival - 0.394 * second + 0.597 * third - 0.395 * last,
    targetY: -0.006 * arrival + 0.021 * second + 0.162 * third - 0.187 * last,
    close: third - last,
  }
}
export type Frame = ReturnType<typeof score>
