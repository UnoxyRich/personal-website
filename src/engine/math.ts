export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ramp = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}
// Rise from 0 to 1 between a and b, stay, then fall between c and d.
export const span = (a: number, b: number, c: number, d: number, v: number) => ramp(a, b, v) * (1 - ramp(c, d, v))

export type Key = [time: number, ...values: number[]]
// A cubic path through timed keys. Tangents come from the neighbours, limited so
// the curve never overshoots a pair of equal keys. Speed stays continuous.
export function track(keys: Key[]) {
  const size = keys[0].length - 1
  const slope = keys.map((key, i) => {
    const result = new Array<number>(size).fill(0)
    if (i === 0 || i === keys.length - 1) return result
    const [a, c] = [keys[i - 1], keys[i + 1]]
    for (let k = 1; k <= size; k++) {
      const left = (key[k] - a[k]) / (key[0] - a[0]),
        right = (c[k] - key[k]) / (c[0] - key[0])
      if (left * right <= 0) continue
      const h0 = key[0] - a[0],
        h1 = c[0] - key[0]
      result[k - 1] = (3 * (h0 + h1)) / ((2 * h1 + h0) / left + (h1 + 2 * h0) / right)
    }
    return result
  })
  const out = new Array<number>(size)
  return (t: number) => {
    let i = 0
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++
    const a = keys[i],
      b = keys[i + 1]
    const h = b[0] - a[0],
      s = clamp((t - a[0]) / h)
    const s2 = s * s,
      s3 = s2 * s
    for (let k = 0; k < size; k++)
      out[k] =
        (2 * s3 - 3 * s2 + 1) * a[k + 1] +
        (s3 - 2 * s2 + s) * h * slope[i][k] +
        (3 * s2 - 2 * s3) * b[k + 1] +
        (s3 - s2) * h * slope[i + 1][k]
    return out
  }
}
