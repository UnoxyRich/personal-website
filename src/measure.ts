// Orthographic, two-sided silhouette test. Pixel centres are sampled once.
// Both masks use the same fixed one-metre field, so reductions in height
// or footprint cannot be hidden by fitting a second bounding box.
import type { Part } from './scene/geometry.ts'
export const size = 1024
export function mask(parts: Part[], yaw: number, pitch: number, width = size) {
  const pixels = new Uint8Array(width * size)
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    a = Math.sin(pitch),
    b = Math.cos(pitch)
  for (const { position: p, index } of parts) {
    const xy = new Float64Array((p.length / 3) * 2)
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const x = p[i],
        y = p[i + 1] - 0.2815,
        z = p[i + 2]
      xy[j] = (0.5 + c * x - s * z) * size - 0.5 - (size - width) / 2
      xy[j + 1] = (0.5 + b * y - a * (s * x + c * z)) * size - 0.5
    }
    for (let i = 0; i < index.length; i += 3) {
      const u = index[i] * 2,
        v = index[i + 1] * 2,
        w = index[i + 2] * 2
      const x0 = xy[u],
        y0 = xy[u + 1],
        x1 = xy[v],
        y1 = xy[v + 1],
        x2 = xy[w],
        y2 = xy[w + 1]
      const minX = Math.ceil(Math.min(x0, x1, x2)),
        maxX = Math.floor(Math.max(x0, x1, x2))
      const minY = Math.ceil(Math.min(y0, y1, y2)),
        maxY = Math.floor(Math.max(y0, y1, y2))
      if (minX < 0 || minY < 0 || maxX >= width || maxY >= size)
        throw Error('Silhouette exceeds measured area')
      const ux = x1 - x0,
        uy = y1 - y0,
        vx = x2 - x0,
        vy = y2 - y0
      const det = ux * vy - vx * uy
      if (Math.abs(det) < 1e-10) continue
      for (let y = minY; y <= maxY; y++) {
        let p = ((minX - x0) * vy - (y - y0) * vx) / det,
          q = ((y - y0) * ux - (minX - x0) * uy) / det
        for (let x = minX; x <= maxX; x++, p += vy / det, q -= uy / det) {
          if (p >= 0 && q >= 0 && p + q <= 1) pixels[y * width + x] = 1
        }
      }
    }
  }
  return pixels
}
export function compareView(original: Part[], optimized: Part[], azimuth: number, elevation: number) {
  const x = (azimuth * Math.PI) / 180,
    y = (elevation * Math.PI) / 180
  const a = mask(original, x, y),
    b = mask(optimized, x, y)
  let union = 0,
    intersection = 0
  for (let k = 0; k < a.length; k++) {
    union += a[k] | b[k]
    intersection += a[k] & b[k]
  }
  return { a, b, intersection, union }
}

export function measure(original: Part[], optimized: Part[]) {
  const measurements = []
  for (const elevation of [-20, 0, 20])
    for (let azimuth = 0; azimuth < 360; azimuth += 15) {
      const { intersection, union } = compareView(original, optimized, azimuth, elevation)
      measurements.push({ azimuth, elevation, intersection, union })
    }
  const scores = measurements.map((m) => m.intersection / m.union)
  return {
    resolution: size,
    measurements,
    minimum: Math.min(...scores),
    average: scores.reduce((a, b) => a + b, 0) / scores.length,
  }
}
