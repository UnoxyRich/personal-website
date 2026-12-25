import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Subject } from './space.ts'

// Every row goes once around the subject. Duplicate just the last vertex
// so the surface has a continuous angle on either side of its UV seam.
// The second patch follows the arch of a handle or the parasol's shaft.
export function correspond(from: Subject, to: Subject) {
  const rowCount = 49
  const size = rowCount * (168 + 8)
  const a = from.contour,
    b = to.contour
  if (a.length !== size * 3 || b.length !== a.length) throw Error('Mismatched subject contours')
  const n = size + 2 * rowCount
  const current = new Float32Array(n * 3)
  const target = new Float32Array(n * 3)
  const uv = new Float32Array(n * 2)
  const index: number[] = []
  let first = 0,
    out = 0
  for (const columns of [168, 8]) {
    for (let j = 0; j < rowCount; j++) {
      for (let i = 0; i <= columns; i++) {
        const k = 3 * (first + j * columns + (i % columns))
        for (let d = 0; d < 3; d++) {
          current[out * 3 + d] = a[k + d]
          target[out * 3 + d] = b[k + d]
        }
        uv[out * 2] = i / columns
        uv[out * 2 + 1] = j / (rowCount - 1) + (first ? 2 : 0)
        const above = out - columns - 1
        if (i && j) index.push(above - 1, out - 1, out, out, above, above - 1)
        out++
      }
    }
    first += columns * rowCount
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(current, 3))
  mesh.setAttribute('destination', new Float32BufferAttribute(target, 3))
  mesh.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  mesh.setIndex(index)
  return mesh
}
