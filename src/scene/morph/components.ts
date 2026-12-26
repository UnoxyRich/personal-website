import type { Solid } from './pair.ts'

// Restore the components of a material batch without relying on face order.
export function components({ position: p, index: f }: Solid) {
  const root = Uint32Array.from({ length: p.length / 3 }, (_, i) => i)
  function get(i: number): number {
    while (root[i] !== i) {
      root[i] = root[root[i]]
      i = root[i]
    }
    return i
  }
  for (let i = 0; i < f.length; i += 3) {
    const start = get(f[i])
    root[get(f[i + 1])] = start
    root[get(f[i + 2])] = start
  }
  const parts = new Map<number, number[]>()
  for (const n of f) {
    const id = get(n)
    const part = parts.get(id)
    if (part) part.push(n)
    else parts.set(id, [n])
  }
  return Array.from(parts.values())
}
