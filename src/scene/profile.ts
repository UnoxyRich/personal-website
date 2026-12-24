import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Lantern } from './geometry.ts'

type Skin = { position: Float32Array; index: Uint16Array }
// Match named *horizontal cross sections* of the two lamps. Their meshes
// have different topology, but each strip stays connected as the camera
// travels from the bronze hexagon to the bulging paper ribs.
const levels = [
  [-0.206, -0.13],
  [-0.186, -0.11],
  [-0.167, -0.091],
  [-0.154, -0.084],
  [-0.138, -0.07],
  [-0.126, -0.057],
  [-0.119, -0.047],
  [-0.11, -0.026],
  [-0.088, 0.015],
  [-0.066, 0.064],
  [-0.044, 0.118],
  [-0.022, 0.179],
  [0, 0.245],
  [0.022, 0.317],
  [0.044, 0.378],
  [0.066, 0.444],
  [0.088, 0.501],
  [0.11, 0.545],
  [0.119, 0.56],
  [0.126, 0.569],
  [0.131, 0.577],
  [0.135, 0.591],
  [0.147, 0.603],
  [0.163, 0.617],
  [0.177, 0.628],
  [0.188, 0.639],
  [0.199, 0.648],
  [0.216, 0.672],
  [0.224, 0.759],
  [0.24, 0.828],
  [0.33, 1.15],
  [0.56, 1.48],
]
const slices = 72
function sample(skins: Skin[], centerX: number, centerZ: number, y: number, angle: number, isPaper: boolean) {
  const cuts: number[][] = []
  for (const { position: p, index } of skins) {
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3,
        b = index[i + 1] * 3,
        c = index[i + 2] * 3
      if (p[a + 1] > y === p[b + 1] > y && p[a + 1] > y === p[c + 1] > y) continue
      const segment: number[] = []
      for (let j = 0; j < 3; j++) {
        const s = index[i + j] * 3,
          e = index[i + ((j + 1) % 3)] * 3
        if (p[s + 1] > y === p[e + 1] > y) continue
        const q = (y - p[s + 1]) / (p[e + 1] - p[s + 1])
        segment.push(p[s] + q * (p[e] - p[s]) - centerX, p[s + 2] + q * (p[e + 2] - p[s + 2]) - centerZ)
      }
      if (segment.length === 4) cuts.push(segment)
    }
  }
  const ring = []
  for (let i = 0; i <= slices; i++) {
    const theta = (i / slices) * Math.PI * 2 + angle
    const x = Math.sin(theta),
      z = Math.cos(theta)
    let radius = 0
    for (const [ax, az, bx, bz] of cuts) {
      const a = ax * z - az * x,
        b = bx * z - bz * x
      const k = a / (a - b)
      if (k >= 0 && k <= 1) {
        const d = (ax + k * (bx - ax)) * x + (az + k * (bz - az)) * z
        if (d < (isPaper ? 0.26 : y < 0.116 ? 0.117 : 0.169)) radius = Math.max(radius, d)
      }
    }
    if (isPaper && y > 0.644) radius = 0.006
    else if (!isPaper && y > 0.221) radius = 0.009
    else if (!radius) radius = isPaper ? 0.026 : 0.014
    ring.push(x * radius + centerX, y, z * radius + centerZ)
  }
  return ring
}
export function matchProfiles(bronze: Lantern, shade: Skin) {
  const a: number[] = [],
    b: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const pieces = bronze.parts.filter((p) => !p.name.startsWith('Bell') && !p.name.startsWith('Tongue'))
  for (let j = 0; j < levels.length; j++) {
    const [h, k] = levels[j]
    a.push(...sample(pieces, 0, 0, h, 0.91, false))
    b.push(...sample([shade], -1.496, 0.0 - 8.72, k, -0.04, true))
    for (let i = 0; i <= slices; i++) {
      uv.push(i / slices, j / (levels.length - 1))
      const v = j * (slices + 1) + i
      if (i && j) indices.push(v - slices - 2, v - 1, v, v, v - slices - 1, v - slices - 2)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(a, 3))
  geo.setAttribute('destination', new Float32BufferAttribute(b, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}
