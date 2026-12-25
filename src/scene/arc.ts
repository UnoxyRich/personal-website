import { BufferAttribute, BufferGeometry } from 'three'
import { eases } from 'animejs/easings'
import { mix, ramp } from '../timeline.ts'

// Corresponding camera rays run across both gardens. The two depths of
// each ray come from the actual 3D passes, including the animated foliage.
// Neighbouring triangles share their vertices across the entire turn.
export function topology(columns: number, rows: number) {
  const geometry = new BufferGeometry()
  const positions = new Float32Array((columns + 1) * (rows + 1) * 3)
  const cells = []
  let seed = 11937
  const jitter = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= columns; i++) {
      const a = j * (columns + 1) + i
      positions[3 * a] =
        i === 0 || i === columns ? i / columns : (i + ((j % 2) - 0.5) * 0.49 + jitter() * 0.56) / columns
      positions[3 * a + 1] = j === 0 || j === rows ? j / rows : (j + jitter() * 0.55) / rows
      // Three colours suffice for a triangular lattice with alternate rows offset.
      positions[3 * a + 2] = (i + (j % 2 ? 2 : 0)) % 3
      if (i === columns || j === rows) continue
      const b = a + 1,
        c = a + columns + 1,
        d = c + 1
      if (j % 2 === 0) cells.push(a, b, c, b, d, c)
      else cells.push(a, b, d, a, d, c)
    }
  }
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setIndex(cells)
  return geometry
}

export const traceAt = (q: number) => ramp(0.012, 0.269, q) * ramp(0.988, 0.731, q)
export const sweepAt = (q: number) => mix(q, eases.inOutSine(q), 0.78)
