import { Euler, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix, ramp } from '../timeline.ts'

export type Motion = { aspect: number; x: number; y: number; time: number }
type Mark = {
  // Native wide composition, followed by the point for the pointer parallax.
  frame: [number, number]
  aim: [number, number, number]
}
const marks: Record<string, Mark> = {
  '07': {
    frame: [0.24, 0.414],
    aim: [0.237, 0.356, 10.1],
  },
  '05': {
    frame: [0.51, 0.42],
    aim: [0.574, 0.485, 26.8],
  },
  '06': {
    frame: [0.59, 0.703],
    aim: [0.6, 0.64, 12.4],
  },
  '01': {
    frame: [0.393, 0.607],
    aim: [0.44, 0.65, 4.1],
  },
  '04': {
    frame: [0.628, 0.642],
    aim: [0.67, 0.621, 6.3],
  },
  '02': {
    frame: [0.4, 0.488],
    aim: [0.48, 0.386, 2.99],
  },
  '08': {
    frame: [0.54, 0.49],
    aim: [0.552, 0.49, 26.8],
  },
  '09': {
    frame: [0.65, 0.43],
    aim: [0.565, 0.555, 6.8],
  },
}

const axis = new Euler(0, 0, 0, 'YXZ')
const aim = new Vector3()

// Hold each Blender camera at its wide composition. Only the pointer and
// ambient drift move this eye. The scroll phase lives on the shared rig.
export function wideView(eye: PerspectiveCamera, id: string, bounds: number[], m: Motion) {
  const mark = marks[id]
  const [l, r, b, t] = bounds
  const w = r - l,
    h = t - b
  const { x, y, time, aspect } = m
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
  const reach = d * 0.969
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

  const near = 0.027
  const half = h * high * 0.5
  eye.projectionMatrix.makePerspective(
    (cx - half * aspect) * near,
    (cx + half * aspect) * near,
    (cy + half) * near,
    (cy - half) * near,
    near,
    950,
  )
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
  eye.updateMatrixWorld()
  return reach
}
