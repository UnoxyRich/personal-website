import { Vector3 } from 'three'
import { PLATE, plateLens, SEAT } from './engine/eye.ts'
import { clamp, mix, ramp, span, track, type Key } from './engine/math.ts'
import type { Look } from './engine/stage.ts'

// Lengths are in screens. The last one includes the screen that stays when the page ends.
// One number runs the whole page. Its integer part is the chapter, its fraction is
// how far the reader has scrolled through it.
export const chapters = [
  { id: 'top', length: 1.1, read: 0 },
  { id: 'waste', length: 1.05, read: 0.42 },
  { id: 'hidden', length: 1.05, read: 0.42 },
  { id: 'shape', length: 1.25, read: 0.48 },
  { id: 'tests', length: 1, read: 0.6 },
  { id: 'light', length: 1.1, read: 0.7 },
  { id: 'pixels', length: 1.55, read: 0.5 },
  { id: 'proof', length: 0.9, read: 0.45 },
  { id: 'research', length: 1.62, read: 0.45 },
  { id: 'play', length: 1.85, read: 0.8 },
] as const
// Where each chapter says the most in one still picture, for readers who prefer less motion.
export const poses = [0.01, 1.42, 2.24, 3.42, 4.8, 5.62, 6.76, 7.5, 8.6, 9.97]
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
  [4.22, -0.86, 0.1, 1.98, -0.88, -0.14, 0, 2.95, -0.02, -0.4, 1],
  [4.82, -1.06, 0.12, 1.9, -0.88, -0.14, 0, 2.95, 0, -0.4, 1],
  [5.16, -1.02, 0.02, 0.55, -0.8, 0.27, -5, 3.75, 0, 0, 1],
  [5.5, -0.7, 0, 0.95, -0.8, 0.25, -5, 3.65, 0, 0, 1],
  [6.0, sx, sy, sz, sx, sy, sz - 9, 3.5, 0, 0, 0],
  [7.95, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [8.35, -8.6, 5.4, 9.2, -0.4, -1, -3.2, 1.75, -0.42, 0.02, 1],
  [8.95, -11.6, 5.6, 4.6, -0.4, -1.1, -3.8, 1.8, -0.42, 0.02, 1],
  [9.46, -1.5, 4.55, 1.5, -0.9, 5.3, -14, 1.75, 0, 0, 1],
  [10, -0.9, 4.4, 0.6, -0.9, 5.42, -14, 1.75, 0, 0, 1],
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
  [4.22, -0.94, 0.14, 2.96, -0.99, -0.13, 0, 1.66, 0, 0.12, 1],
  [4.82, -1.04, 0.16, 2.86, -0.99, -0.13, 0, 1.66, 0, 0.12, 1],
  [5.16, -0.98, 0, 0.75, -0.7, 0.24, -5, 3.3, 0, 0.12, 1],
  [5.5, -0.72, 0, 1.15, -0.7, 0.22, -5, 3.2, 0, 0.12, 1],
  [6.0, sx, sy, sz, sx, sy, sz - 9, 3.2, 0, 0, 0],
  [7.95, sx, sy, sz, sx, sy, sz - 9, 2.1, 0, 0, 0],
  [8.35, -11.2, 7.4, 12.6, -0.6, -1, -3.4, 2, 0, 0.5, 1],
  [8.95, -14.6, 7.4, 7.6, -0.6, -1, -4, 2, 0, 0.5, 1],
  [9.46, -1.3, 4.5, 1.4, -0.9, 5.3, -14, 1.75, 0, 0, 1],
  [10, -0.9, 4.4, 0.6, -0.9, 5.42, -14, 1.75, 0, 0, 1],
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

export type Input = {
  x: number
  y: number
  spin: number
  width: number
  height: number
  ratio: number
  // Where the reader left the comparison line, as a share of the screen.
  line: number
  // Zero while the reader holds that line, so both pictures line up.
  loose: number
  still: boolean
}

// One falling leaf, measured in the original picture. The pixels chapter dives into it.
const leaf = { u: 0.4781, v: 0.7597, wide: 0.0052 }
const ray = [(leaf.u - 0.5) / PLATE.focal, (leaf.v - PLATE.rise) / (PLATE.focal * PLATE.aspect)]
const ACROSS = 17

// First the lens zooms until the leaf is 17 pixels wide. Then the pixels themselves grow.
function dive(t: number, focal: number, shift: [number, number], { width, height, ratio }: Input) {
  const depth = span(6.06, 6.4, 6.76, 7, t)
  const aspect = width / height,
    phone = aspect < 0.9
  const plate = (width * ratio * focal) / aspect / (2 * PLATE.focal)
  const lens = clamp(ACROSS / (leaf.wide * plate), 1, 8),
    square = (Math.min(width * 0.6, height * 0.46) * ratio) / ACROSS
  const total = Math.pow(lens * square, depth)
  const slide = (1 - 1 / total) / (1 - 1 / (lens * square))
  const near = focal * Math.pow(lens, depth)
  const home = [(focal / aspect) * ray[0] + shift[0], focal * ray[1] + shift[1]]
  const x = mix(home[0], phone ? 0.02 : 0.36, slide),
    y = mix(home[1], phone ? 0.36 : 0.14, slide)
  return {
    focal: near,
    shift: [x - (near / aspect) * ray[0], y - near * ray[1]] as [number, number],
    loupe: { x, y, zoom: Math.pow(square, depth), sparse: ramp(6.36, 6.48, t), fill: ramp(6.54, 6.72, t) },
  }
}

export function look(t: number, input: Input): Look {
  const { x, y, spin, still } = input
  const aspect = input.width / input.height
  const phone = aspect < 0.9
  const p = (phone ? paths.tall : paths.wide)(t)
  const plate = plateLens(aspect)
  const away = p[9]
  eye.set(p[0], p[1], p[2])
  aim.set(p[3], p[4], p[5])
  // Pointer movement walks the camera around whatever it is looking at.
  if (!still) {
    const near = span(3, 3.3, 4.9, 5.15, t)
    const freedom = mix(mix(0.012, 0.075, away), 0.3, near) * (1 - span(6.02, 6.1, 6.96, 7.04, t)) * mix(1, input.loose, span(6.96, 7.02, 7.96, 8.05, t)) * mix(1, 0.22, ramp(9, 9.4, t))
    const dx = eye.x - aim.x,
      dz = eye.z - aim.z
    const r = Math.hypot(dx, dz),
      a = Math.atan2(dx, dz) + x * freedom
    eye.x = aim.x + Math.sin(a) * r
    eye.z = aim.z + Math.cos(a) * r
    eye.y += y * freedom * 0.5 * Math.hypot(r, eye.y - aim.y)
  }
  const focal = Math.exp(mix(Math.log(plate.focal), Math.log(p[6] * (phone ? 1 : clamp(aspect / 1.6, 0.72, 1))), away))
  let shift: [number, number] = [mix(plate.shift[0], p[7], away), mix(plate.shift[1], p[8], away)]
  let zoomed = focal,
    loupe = { x: 0, y: 0, zoom: 1, sparse: 0, fill: 0 }
  if (t > 6.06 && t < 7) ({ focal: zoomed, shift, loupe } = dive(t, focal, shift, input))
  const outside = span(0.3, 0.75, 4.92, 5.12, t) + span(8, 8.35, 9.02, 9.42, t)
  // Everything goes dark, then the scene's own lights return one group at a time.
  const lights = [ramp(5.18, 5.3, t), ramp(5.34, 5.46, t), ramp(5.5, 5.6, t), ramp(5.7, 5.86, t)].map((v) => Math.max(v, 1 - ramp(4.9, 5.04, t))) as Look['lights']
  const culled = ramp(2.36, 2.88, t) * (1 - ramp(7.86, 8.2, t))
  // The extra geometry starts and ends fully collapsed on the return trip.
  const extra = (t > 0.14 && t < 2.92) || t > 7.84
  const shell = span(0.14, 0.26, 2.36, 2.78, t) + span(7.84, 7.98, 8.92, 9.24, t)
  const cutaway = span(0.385, 0.765, 2.85, 3, t) + ramp(7.97, 8.165, t)
  // Only the two handoffs need both the full and reconstructed images.
  const rebuild = span(6.005, 6.115, 6.945, 7.065, t)
  const lantern = span(3.02, 3.26, 4.86, 5.06, t)
  const walking = t > 8.0 && t < 9.4
  if (walking) {
    const w = walk(t)
    walker.eye.set(w[0], w[1], w[2])
    walker.aim.set(w[3], w[4], w[5])
  }
  return {
    lens: { eye, aim, focal: zoomed, shift },
    near: mix(mix(0.02, 0.5, away), 0.02, span(2.95, 3.15, 5.1, 5.3, t)),
    mask: span(0.16, 0.4, 4.92, 5.1, t) + span(7.93, 8.14, 9.08, 9.38, t),
    shell,
    cutaway,
    dark: Math.min(1, outside),
    glow: 1 - 0.55 * lantern,
    lines: span(0.4, 0.9, 4.85, 5, t) + ramp(8.1, 8.4, t) * 0.8,
    cull: culled,
    ridge: extra,
    rest: extra,
    paint: 1 - 0.68 * lantern,
    open: span(3.16, 3.42, 3.82, 4.06, t),
    settle: ramp(3.46, 3.76, t),
    real: span(2.98, 3.2, 5.5, 5.95, t),
    wire: span(3.12, 3.34, 3.84, 4.1, t) * 0.92,
    flame: lights[3],
    lights,
    evening: ramp(9.02, 9.42, t),
    spin: spin + 0.9 * ramp(3.1, 4, t) - 0.9 * ramp(4.9, 5.6, t),
    focus: -1,
    focusing: 0,
    mirror: 1 - ramp(2.78, 3.05, t) + span(5.28, 5.59, 8.84, 9, t) + ramp(9.02, 9.12, t),
    scrim: [
      phone ? 0 : 0.9 * span(6.08, 6.24, 6.88, 7, t),
      phone ? 0 : 0.78 * span(8.1, 8.3, 8.95, 9.15, t),
      Math.max(
        0.55 * span(6.08, 6.24, 6.88, 7, t),
        0.45 * span(7, 7.1, 7.94, 8.05, t),
        phone ? 0.86 * span(7.95, 8.1, 9, 9.14, t) : 0,
        phone ? 0.6 * span(0.9, 1.05, 5.9, 6, t) : 0,
      ),
      Math.max(phone ? 0 : 0.6 * span(6.12, 6.3, 6.84, 6.96, t), 0.62 * ramp(9.3, 9.6, t)),
    ],
    hush: phone ? mix(0.56, 1.02, ramp(7.94, 8.15, t)) : 0.56,
    vignette: 0.3,
    // The name sinks out of the way before the picture is compared with the original.
    rise: 1 - ramp(4.95, 5.1, t),
    quarter: rebuild > 0,
    fullShare: rebuild > 0 ? 1 - rebuild : 0,
    loupe,
    split: t > 7 && t < 8.02 ? input.line * ramp(7.02, 7.24, t) * (1 - ramp(7.79, 7.95, t)) : -1,
    fade: 1,
    beam: span(0.35, 0.95, 2.75, 3, t) + span(8.05, 8.3, 8.95, 9.2, t) * 1.2,
    shafts: span(0.3, 0.9, 2.7, 2.95, t) * 0.85,
    watch: walking ? walker : null,
    ask: span(8.02, 8.27, 9.12, 9.365, t),
    trials: ramp(4.12, 4.7, t) * 66 * (1 - ramp(4.92, 5.04, t)),
    crown: ramp(4.68, 4.76, t),
    dock: ramp(4.8, 4.96, t),
    lift: ramp(8.98, 9.9, t),
  }
}
