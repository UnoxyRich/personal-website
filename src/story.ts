import { Vector3 } from 'three'
import { plateLens, SEAT } from './engine/eye.ts'
import { clamp, mix, ramp, span, track, type Key } from './engine/math.ts'
import type { Look } from './engine/stage.ts'

// One number runs the whole page. Its integer part is the chapter, its fraction is
// how far the reader has scrolled through it.
export const chapters = [
  { id: 'top', length: 0.95, read: 0 },
  { id: 'waste', length: 1.25, read: 0.42 },
  { id: 'hidden', length: 1.25, read: 0.42 },
  { id: 'shape', length: 1.45, read: 0.48 },
  { id: 'tests', length: 1.2, read: 0.6 },
  { id: 'light', length: 1.25, read: 0.7 },
  { id: 'pixels', length: 1.3, read: 0.5 },
  { id: 'proof', length: 1, read: 0.45 },
  { id: 'labs', length: 1.6, read: 0.45 },
  { id: 'play', length: 1.1, read: 0.8 },
] as const
export const at = Object.fromEntries(chapters.map((c, i) => [c.id, i])) as Record<(typeof chapters)[number]['id'], number>

const [sx, sy, sz] = SEAT.toArray()
// Time, eye xyz, aim xyz, focal, shift xy, and how far the lens has left the seat.
const wide: Key[] = [
  [0, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [0.22, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [0.7, -3.4, 1.05, 8.3, -0.7, -0.3, -4.6, 1.85, 0, 0, 1],
  [1.2, -9.3, 3.7, 6.9, -0.4, -0.7, -3.1, 2.0, 0.06, 0.06, 1],
  [1.75, -10.4, 3.9, 4.7, -0.3, -0.7, -3.5, 2.05, 0.08, 0.08, 1],
  [2.15, -20, 13.5, 16, 0.5, 0.6, -40, 2.0, 0.12, 0.16, 1],
  [2.62, -17, 9.8, 12.5, -0.6, 0, -18, 2.1, 0.1, 0.12, 1],
  [2.95, -7, 2.1, 6.5, -0.5, -0.1, -3, 2.2, 0.1, 0.04, 1],
  [3.24, -0.62, 0.2, 1.16, 0, 0.075, 0, 2.55, 0.36, -0.02, 1],
  [3.8, -0.34, 0.24, 1.26, 0, 0.09, 0, 2.55, 0.36, -0.02, 1],
  [4.22, 0.62, 0.42, 1.98, 0.9, 0.26, 0.02, 2.75, 0.2, -0.16, 1],
  [4.8, 0.86, 0.36, 1.9, 0.98, 0.24, 0.02, 2.75, 0.2, -0.16, 1],
  [5.2, -1.95, -0.12, 0.95, -0.62, 0.3, -4.4, 2.55, 0.12, -0.06, 1],
  [5.75, -1.62, -0.14, 1.2, -0.62, 0.28, -4.4, 2.5, 0.12, -0.06, 1],
  [6.12, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [7.95, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [8.35, -8.2, 5.2, 9.6, -0.5, -1, -3.4, 1.9, -0.3, 0.02, 1],
  [8.95, -11.6, 5.4, 4.6, -0.6, -1.1, -4, 1.95, -0.3, 0.02, 1],
  [9.45, -2.4, 3.1, 7.4, -0.9, 5.4, -14, 1.75, 0, -0.1, 1],
  [10, -0.9, 3.5, 7.8, -0.8, 7.2, -14, 1.75, 0, -0.1, 1],
]
// Phones keep the subject in the upper half and the words below it.
const tall: Key[] = [
  [0, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [0.22, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [0.7, -2.6, 1.3, 9.2, -0.6, -0.3, -4.6, 1.9, 0, 0.1, 1],
  [1.2, -11.8, 5.6, 9.6, -0.6, -0.9, -3.4, 2.1, 0, 0.34, 1],
  [1.75, -13, 5.8, 7.4, -0.5, -0.9, -3.6, 2.1, 0, 0.34, 1],
  [2.15, -24, 19, 26, -1, 0, -46, 1.75, 0, 0.4, 1],
  [2.62, -19, 13, 17, -1.5, -0.4, -14, 1.9, 0, 0.36, 1],
  [2.95, -7, 2.4, 7.4, -0.5, -0.1, -3, 2.1, 0, 0.3, 1],
  [3.24, -0.8, 0.26, 1.7, 0, 0.08, 0, 2.6, 0, 0.42, 1],
  [3.8, -0.48, 0.3, 1.82, 0, 0.09, 0, 2.6, 0, 0.42, 1],
  [4.22, 1.02, 0.5, 3.7, 1.02, 0.2, 0.02, 2.5, 0, 0.3, 1],
  [4.8, 1.1, 0.46, 3.6, 1.04, 0.2, 0.02, 2.5, 0, 0.3, 1],
  [5.2, -1.95, -0.12, 1.5, -0.7, 0.2, -4.4, 2.6, 0, 0.26, 1],
  [5.75, -1.62, -0.14, 1.7, -0.7, 0.18, -4.4, 2.5, 0, 0.26, 1],
  [6.12, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [7.95, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [8.35, -11.2, 7.4, 12.6, -0.6, -1, -3.4, 2, 0, 0.5, 1],
  [8.95, -14.6, 7.4, 7.6, -0.6, -1, -4, 2, 0, 0.5, 1],
  [9.45, -1.6, 3.1, 8.6, -0.8, 6, -14, 1.75, 0, 0, 1],
  [10, -0.9, 3.5, 9, -0.8, 7.6, -14, 1.75, 0, 0, 1],
]
const paths = { wide: track(wide), tall: track(tall) }

// The walk in the last chapter: out of the seat, through the doors, under the maple.
const walk = track([
  [8, sx, sy, sz, sx, sy, sz - 9],
  [8.15, sx, sy, sz, sx, sy, sz - 9],
  [8.4, -1.5, 0.05, 3.2, 0.5, 0.2, -6],
  [8.62, -0.4, -0.1, 0.2, -2.6, 0.3, -7],
  [8.82, 0.9, -0.3, -1.4, 0.6, 0.6, -12],
  [9.1, 0.2, -0.2, -2.2, 3.4, 0.7, -9],
] as Key[])

const eye = new Vector3(),
  aim = new Vector3(),
  walker = { eye: new Vector3(), aim: new Vector3() }

export type Input = { x: number; y: number; spin: number; aspect: number; still: boolean }

export function look(t: number, { x, y, spin, aspect, still }: Input): Look {
  const phone = aspect < 0.9
  const p = (phone ? paths.tall : paths.wide)(t)
  const plate = plateLens(aspect)
  const away = p[9]
  eye.set(p[0], p[1], p[2])
  aim.set(p[3], p[4], p[5])
  // Pointer movement walks the camera around whatever it is looking at.
  if (!still) {
    const near = span(3, 3.3, 4.9, 5.15, t)
    const freedom = mix(mix(0.021, 0.075, away), 0.3, near) * (1 - span(6.1, 6.2, 7.9, 8.05, t))
    const dx = eye.x - aim.x,
      dz = eye.z - aim.z
    const r = Math.hypot(dx, dz),
      a = Math.atan2(dx, dz) + x * freedom
    eye.x = aim.x + Math.sin(a) * r
    eye.z = aim.z + Math.cos(a) * r
    eye.y += y * freedom * 0.5 * Math.hypot(r, eye.y - aim.y)
  }
  const focal = Math.exp(mix(Math.log(plate.focal), Math.log(p[6] * (phone ? 1 : clamp(aspect / 1.6, 0.72, 1))), away))
  const outside = span(0.3, 0.75, 5.85, 6.1, t) + span(8, 8.35, 20, 21, t)
  const culled = ramp(2.36, 2.88, t) * (1 - ramp(8.02, 8.38, t))
  const lantern = span(3.02, 3.26, 4.86, 5.06, t)
  const walking = t > 8.0 && t < 9.4
  if (walking) {
    const w = walk(t)
    walker.eye.set(w[0], w[1], w[2])
    walker.aim.set(w[3], w[4], w[5])
  }
  return {
    lens: { eye, aim, focal, shift: [mix(plate.shift[0], p[7], away), mix(plate.shift[1], p[8], away)] },
    near: mix(mix(0.02, 0.5, away), 0.02, span(2.95, 3.15, 5.1, 5.3, t)),
    mask: walking ? 1 : span(0.16, 0.4, 5.92, 6.1, t),
    dark: Math.min(1, outside),
    glow: 1 - 0.55 * lantern,
    lines: span(0.4, 0.9, 5, 5.2, t) + ramp(8.1, 8.4, t) * 0.8,
    cull: culled,
    ridge: (t > 0.14 && t < 2.92) || t > 8.02,
    rest: (t > 0.14 && t < 2.92) || t > 8.02,
    paint: 1 - 0.68 * lantern,
    open: span(3.16, 3.42, 3.82, 4.06, t),
    settle: ramp(3.46, 3.76, t),
    real: span(2.98, 3.2, 5.5, 5.95, t),
    wire: span(3.12, 3.34, 3.84, 4.1, t) * 0.92,
    flame: 1,
    spin: spin + 0.9 * ramp(3.1, 4, t) - 0.9 * ramp(4.9, 5.6, t),
    focus: -1,
    focusing: 0,
    mirror: Math.min(1, 1 - ramp(0.85, 1.15, t) + ramp(5.85, 6, t) * (1 - ramp(8.2, 8.5, t))),
    scrim: [0, 0, 0, 0],
    vignette: 0.3,
    rise: 1,
    fade: 1,
    beam: span(0.35, 0.95, 2.75, 3, t) + span(8.05, 8.3, 8.95, 9.2, t) * 1.2,
    shafts: span(0.3, 0.9, 2.7, 2.95, t) * 0.85 + span(5.1, 5.3, 5.9, 6.05, t) * 0.55,
    watch: walking ? walker : null,
    ask: span(8.04, 8.22, 9.15, 9.4, t),
    trials: ramp(4.12, 4.7, t) * 66 * (1 - ramp(4.92, 5.04, t)),
    crown: ramp(4.68, 4.76, t),
    dock: ramp(4.8, 4.96, t),
    lift: ramp(8.98, 9.9, t),
  }
}
