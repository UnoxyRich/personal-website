// Separate corners let a face carry a distinct wire color on each edge.
// Use the same packed stream on the web, for poster frames and in the count tests.
export type V = [number, number, number]
export const tau = Math.PI * 2
export function seed(n: number) {
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}
export function saturate(t: number) {
  return Math.min(1, Math.max(0, t))
}
export function ease(a: number, b: number, n: number) {
  const t = saturate((n - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function blend(a: V, b: V, w: number): V {
  return [a[0] + w * (b[0] - a[0]), a[1] + w * (b[1] - a[1]), a[2] + w * (b[2] - a[2])]
}
export function scale(p: V, k: number): V {
  return [k * p[0], k * p[1], k * p[2]]
}
export function add(a: V, b: V): V {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
export function sub(a: V, b: V): V {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
export function cross(a: V, b: V): V {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
export function unit(v: V) {
  return scale(v, 1 / (Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1))
}
export function normal(a: V, b: V, c: V) {
  return unit(cross(sub(b, a), sub(c, a)))
}

export type Model = { vertices: Float32Array; triangles: number }
export class Mesh {
  private vertices: Float32Array
  private cursor = 0
  constructor(size = 4096) {
    this.vertices = new Float32Array(18 * size)
  }
  private vertex(p: V, color: V) {
    const v = this.vertices
    v[this.cursor++] = p[0]
    v[this.cursor++] = p[1]
    v[this.cursor++] = p[2]
    v[this.cursor++] = color[0] / 255
    v[this.cursor++] = color[1] / 255
    v[this.cursor++] = color[2] / 255
  }
  tri(a: V, b: V, c: V, color: V, bc: V = color, cc: V = color) {
    if (this.cursor + 18 > this.vertices.length) {
      const more = new Float32Array(this.vertices.length * 2)
      more.set(this.vertices)
      this.vertices = more
    }
    this.vertex(a, color)
    this.vertex(b, bc)
    this.vertex(c, cc)
  }
  finish(): Model {
    return { vertices: this.vertices.subarray(0, this.cursor), triangles: this.cursor / 18 }
  }
}
