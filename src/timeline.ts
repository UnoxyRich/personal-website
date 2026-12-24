// One reversible score for the camera, object shapes, light and typography.
// All values depend on scroll distance. Nothing advances on a timer.
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ramp(a: number, b: number, value: number) {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const stops = [0.145, 0.388, 0.641, 0.919] as const
export const cue = [...stops, 1]
export const labels = ['Threshold', 'Moonrise', 'Maple', 'Nightfall'] as const

export function score(p: number, reduced = false) {
  const at = (a: number, b: number) => ramp(a, b, p)
  const passage = (a: number, b: number, c: number, d: number) => at(a, b) * (1 - at(c, d))
  const subject = p < 0.271 ? 0 : p < 0.511 ? 1 : p < 0.791 ? 2 : 3
  const copy = [
    1 - at(0.078, 0.106),
    passage(0.107, 0.13, 0.185, 0.21),
    passage(0.324, 0.361, 0.428, 0.459),
    passage(0.563, 0.606, 0.675, 0.71),
    passage(0.858, 0.895, 0.953, 0.995),
  ]
  const light =
    at(0.004, 0.076) *
    (1 -
      passage(0.191, 0.258, 0.284, 0.358) -
      passage(0.44, 0.499, 0.53, 0.601) -
      passage(0.69, 0.761, 0.794, 0.887))
  return {
    p,
    copy,
    subject,
    light,
    drift: reduced ? 0 : at(0, 0.205),
    roof: at(reduced ? 0.246 : 0.185, reduced ? 0.29 : 0.349),
    approach: at(reduced ? 0.477 : 0.415, reduced ? 0.542 : 0.609),
    unfold: at(reduced ? 0.497 : 0.481, reduced ? 0.539 : 0.608),
    fan: at(reduced ? 0.754 : 0.697, reduced ? 0.803 : 0.819),
    settle: at(reduced ? 0.808 : 0.786, reduced ? 0.846 : 0.892),
    garden: at(reduced ? 0.803 : 0.751, reduced ? 0.846 : 0.897),
    night: at(0.884, 1),
    linger: reduced ? 0 : at(0.603, 0.711),
  }
}
export type Frame = ReturnType<typeof score>
