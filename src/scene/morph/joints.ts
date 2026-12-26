import { Vector3 } from 'three'
import type { Pair, Pose } from './pair.ts'

// Every junction has two Blender positions. Choose the parent once, using
// both cameras together, so the connection survives at every intermediate
// pose. Angles and relative depth keep the score independent of scene scale.
export function bearing(
  pair: Pair,
  camera: Pose,
  x: number,
  y: number,
  z: number,
  out: Float32Array,
  i: number,
) {
  const m = camera.clip
  const d = Math.max(0.025, m[3] * x + m[7] * y + m[11] * z + m[15])
  const u = (m[0] * x + m[4] * y + m[8] * z + m[12]) / d
  const v = (m[1] * x + m[5] * y + m[9] * z + m[13]) / d
  out[i] = Math.atan(u * Math.tan(0.5 * pair.arc)) / pair.arc
  out[i + 1] = (v * 0.5) / pair.aspect
  out[i + 2] = 0.205 * Math.log2(d / camera.range)
}

export function joint(pair: Pair, a: Vector3, b: Vector3) {
  const key = new Float32Array(6)
  bearing(pair, pair.start, a.x, a.y, a.z, key, 0)
  bearing(pair, pair.end, b.x, b.y, b.z, key, 3)
  return { a, b, key }
}

export type Joint = ReturnType<typeof joint>

export function span(a: Float32Array, b: Float32Array) {
  const x = a[0] - b[0],
    y = a[1] - b[1],
    z = a[2] - b[2]
  const u = a[3] - b[3],
    v = a[4] - b[4],
    w = a[5] - b[5]
  return x * x + y * y + z * z + u * u + v * v + w * w
}
