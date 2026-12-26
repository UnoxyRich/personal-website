import { BufferGeometry, Float32BufferAttribute } from 'three'

export const TAU = Math.PI * 2
type Point = readonly [radius: number, depth: number]

// The optical axis is +Z. Store the real surface coordinates with each strip.
// Separate vertices across a change in slope keep the machined bevels crisp.
export class Part {
  private positions: number[] = []
  private normals: number[] = []
  private info: number[] = []
  private indices: number[] = []
  private sides: number

  constructor(sides: number) {
    this.sides = sides
  }

  turn(path: readonly Point[], finish: number, segments = this.sides, x = 0, y = 0, start = 0, arc = TAU) {
    for (let k = 1; k < path.length; k++) {
      const [r0, z0] = path[k - 1],
        [r1, z1] = path[k]
      const length = Math.hypot(z1 - z0, r1 - r0)
      if (!length) continue
      const nr = (z1 - z0) / length,
        nz = (r0 - r1) / length
      let base = this.positions.length / 3
      for (let j = 0; j <= segments; j++) {
        const a = start + (j / segments) * arc,
          c = Math.cos(a),
          s = Math.sin(a)
        this.positions.push(x + c * r0, y + s * r0, z0, x + c * r1, y + s * r1, z1)
        this.normals.push(nr * c, nr * s, nz, nr * c, nr * s, nz)
        this.info.push(finish, j, 0, finish, j, 1)
        if (j < segments) this.indices.push(base, base + 2, base + 1, base + 2, base + 3, base + 1)
        base += 2
      }
    }
    return this
  }

  band(outer: number, inner: number, a: number, b: number, finish: number, bevel = 0.008) {
    const d = Math.min(bevel, (outer - inner) * 0.4, (b - a) * 0.4)
    return this.turn(
      [
        [outer - d, a],
        [outer, a + d],
        [outer, b - d],
        [outer - d, b],
        [inner + d, b],
        [inner, b - d],
        [inner, a + d],
        [inner + d, a],
        [outer - d, a],
      ],
      finish,
    )
  }

  studs(count: number, offset: number, radius: number, z: number, size: number, finish: number) {
    for (let i = 0; i < count; i++) {
      const a = offset + (i * TAU) / count,
        x = radius * Math.cos(a),
        y = radius * Math.sin(a)
      this.turn(
        [
          [size, z],
          [size, z + 0.006],
          [0.83 * size, z + 0.012],
          [0.47 * size, z + 0.012],
          [0.38 * size, z + 0.005],
          [0, z + 0.005],
        ],
        finish,
        16,
        x,
        y,
      )
    }
    return this
  }

  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    g.setAttribute('machining', new Float32BufferAttribute(this.info, 3))
    g.setIndex(this.indices)
    return g
  }
}
