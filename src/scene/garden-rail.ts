import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix, ramp } from '../timeline.ts'
import { route } from '../tour.ts'
import type { Subject } from './space.ts'

export type Motion = { aspect: number; phase: number; x: number; y: number; time: number }
type Mark = {
  // Native framing, resting focus and subject framing for landscape / portrait.
  frame: [number, number]
  aim: [number, number, number]
  fill: [number, number]
  bearing: number
  rise: number
  travel: number
}
const marks: Record<string, Mark> = {
  '07': {
    travel: 0.43,
    frame: [0.24, 0.414],
    aim: [0.237, 0.356, 10.1],
    fill: [0.845, 1.17],
    bearing: 0.15,
    rise: 0.036,
  },
  '05': {
    travel: 0.23,
    frame: [0.51, 0.42],
    aim: [0.574, 0.485, 26.8],
    fill: [1.075, 0.854],
    bearing: -0.24,
    rise: 0.094,
  },
  '06': {
    travel: 0.62,
    frame: [0.59, 0.703],
    aim: [0.6, 0.64, 12.4],
    fill: [0.79, 1.27],
    bearing: 0.02,
    rise: 0.203,
  },
  '01': {
    travel: 0.48,
    frame: [0.393, 0.607],
    aim: [0.44, 0.65, 4.1],
    fill: [0.86, 1.17],
    bearing: 0.112,
    rise: 0.161,
  },
  '04': {
    travel: 0.56,
    frame: [0.628, 0.642],
    aim: [0.67, 0.621, 6.3],
    fill: [1.025, 0.91],
    bearing: -0.1,
    rise: 0.335,
  },
  '02': {
    travel: 0.77,
    frame: [0.4, 0.488],
    aim: [0.48, 0.386, 2.99],
    fill: [0.928, 0.92],
    bearing: 0.032,
    rise: 0.008,
  },
  '08': {
    travel: 0.49,
    frame: [0.54, 0.49],
    aim: [0.552, 0.49, 26.8],
    fill: [0.814, 0.817],
    bearing: 0.25,
    rise: -0.104,
  },
  '09': {
    travel: 0.53,
    frame: [0.65, 0.43],
    aim: [0.565, 0.555, 6.8],
    fill: [0.89, 0.839],
    bearing: -0.278,
    rise: -0.47,
  },
}

// A different arc for each adjacent pair. Both sides use the same phase,
// lens and projected pivot by the time any vertices move between them.
const arcs = [0, 0.68, 0.811, -0.844, 0.916, -0.923, 0.827, -0.774, 0.922]
const axis = new Euler(0, 0, 0, 'YXZ')
const center = new Vector3()
const ray = new Vector3()
const aim = new Vector3()
const orbit = new Quaternion()

// The golden leaf points down in its native mesh. Turn about its own
// centre in the breeze to keep the same seven veins on corresponding ribs.
export function leafTurn(id: string, phase: number) {
  return id === '08' ? ramp(0.107, 0.435, Math.abs(phase)) * 2.596 : 0
}

export function travel(
  eye: PerspectiveCamera,
  id: string,
  bounds: number[],
  subject: Subject,
  m: Motion,
  outer = false,
) {
  const mark = marks[id]
  const [l, r, b, t] = bounds
  const w = r - l,
    h = t - b
  const { phase, x, y, time, aspect } = m
  const s = Math.abs(phase)
  const arriving = phase <= 0
  const pair = route.indexOf(id) + (arriving ? 0 : 1)
  const phaseOfPair = arriving ? 1 - s : s
  const wide = 0.923 * Math.min(1, (aspect * h) / w)
  const high = 0.923 * Math.min(1, w / (h * aspect))
  const portrait = ramp(1.09, 0.49, aspect)
  const crop =
    id === '01' ? 0.32 : id === '07' ? 0.205 : id === '09' ? 0.62 : id === '04' ? 0.654 : mark.frame[0]
  const u = clamp((mix(mark.frame[0], crop, portrait) - 0.5 * wide) / (1 - wide)) * (1 - wide)
  const v = clamp((mark.frame[1] - 0.5 * high) / (1 - high)) * (1 - high)
  const cx = l + w * (u + 0.5 * wide)
  const cy = t - h * (v + 0.5 * high)
  const [a, c, d] = mark.aim
  const pan = x + 0.088 * Math.sin(time * 0.43)
  const reach = d * (0.969 - 0.009 * Math.sin(time * 0.58))
  const ax = l + w * a,
    ay = t - h * c
  aim.set(d * ax, d * ay, -d)
  axis.set(h * (0.051 * y + 0.009 * Math.sin(time * 0.42)), w * 0.098 * pan, 0.003 * pan)
  eye.quaternion.setFromEuler(axis)
  eye.position
    .set(w * wide * 0.017 * pan - ax, -ay - h * high * 0.011 * y, 1)
    .multiplyScalar(reach)
    .applyQuaternion(eye.quaternion)
    .add(aim)
  center.fromArray(subject.center)
  ray.copy(center).sub(eye.position).applyQuaternion(orbit.copy(eye.quaternion).invert())
  const rest = -ray.z
  const offsetX = (ray.x / rest - cx) / (w * wide)
  const offsetY = (ray.y / rest - cy) / (h * high)

  // Move in metres along the line of sight. Progression in log distance
  // handles the 27 m valley flight and the 4 m tabletop at the same pace.
  const first = pair === 1
  const dolly = ramp(0.006, first ? 0.468 : 0.332, s)
  // On a phone the parasol sits beyond the left edge of the final composition.
  // Follow its centre until the last part of the pullback to the stone light.
  const settle = id === '09' ? mix(0.279, 0.21, portrait) : 0.279
  const track = ramp(0.004, first ? 0.423 : settle, s)
  const turn = ramp(0.052, first ? 0.47 : 0.347, s)
  const macro = Math.max(0.525, 0.395 / aspect)
  const open = ramp(0.055, first ? 0.44 : 0.305, s)
  const gate = mix(h * high, macro, open * (outer ? 0.086 : 1))
  const fill = Math.min(id === '04' && !arriving ? 0.906 : mark.fill[0], aspect * mark.fill[1])
  const end = subject.span / fill
  const size = rest * h * high
  const scale = size * Math.pow(end / size, dolly)
  let distance = scale / gate
  // Keep the surrounding room inside the collision-free part of the
  // dolly. Both rails have precisely the same start and screen pivot.
  // The close lens can continue to circle the model at arm's length.
  if (outer) {
    const q = (1 - distance / rest) / mark.travel
    if (q > 0.32) distance = rest * (1 - mark.travel * (1 - 0.68 * Math.exp((0.32 - q) / 0.68)))
  }
  const spin = arcs[pair] * (2 * ramp(0.148, 0.852, phaseOfPair) - 1)
  const swell = Math.sin(Math.PI * phaseOfPair)
  const bearing = mark.bearing + spin + 0.217 * pan
  const pitch =
    (id === '04' && !arriving ? 1.115 : mark.rise) + 0.126 * y + 0.117 * Math.sin(phaseOfPair * 2 * Math.PI)
  const bank = 0.052 * Math.sin(phaseOfPair * 2 * Math.PI) * arcs[pair] + 0.013 * x
  const arc = outer ? Math.min(0.174, 0.25 * w) : 1
  orbit.setFromEuler(
    axis.set(-(outer && id === '09' ? 0.1 : pitch * arc), bearing * arc, bank * (outer ? 0.35 : 1)),
  )
  eye.quaternion.slerp(orbit, turn)
  const screenX = mix(offsetX, 0.033 * spin + 0.015 * x, track)
  const screenY = mix(offsetY, (pair === 8 ? -0.061 : -0.013) + 0.011 * swell - 0.015 * y, track)
  const left = cx * (1 - track)
  const bottom = cy * (1 - track)
  ray.set(-left - gate * aspect * screenX, -bottom - gate * screenY, 1)
  eye.position.copy(ray).multiplyScalar(distance).applyQuaternion(eye.quaternion).add(center)
  const near = Math.min(0.027, distance * 0.024)
  const half = 0.5 * gate
  eye.projectionMatrix.makePerspective(
    (left - half * aspect) * near,
    (left + half * aspect) * near,
    (bottom + half) * near,
    (bottom - half) * near,
    near,
    950,
  )
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  eye.updateMatrixWorld()
  return mix(reach, distance, track)
}
