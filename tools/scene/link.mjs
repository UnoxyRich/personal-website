// Sample a cubic curve around both closed axes of a Blender chain link.
// Keep topology fixed so fitting the contour cannot add more geometry.
const around = 16,
  sides = 6
function cubic(x, n, get) {
  const i = Math.floor(x),
    t = x - i
  const a = get((i - 1 + n) % n),
    b = get(i % n),
    c = get((i + 1) % n),
    d = get((i + 2) % n)
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}
export const plain = { radius: 1, path: 1, phase: 0, spacing: 0 }

export function link(part, { radius, path, phase, spacing } = plain) {
  const idx = [],
    vertices = []
  if (part.position.length !== 44 * 10 * 3) throw Error('Link profile changed')
  const middle = [0, 0, 0]
  for (let i = 0; i < part.position.length; i++) middle[i % 3] += part.position[i] / 440
  for (let j = 0; j < around; j++) {
    const angle = (2 * Math.PI * j) / around
    const station = (44 * (angle + spacing * Math.sin(2 * angle))) / (2 * Math.PI)
    for (let i = 0; i < sides; i++) {
      for (let k = 0; k < 3; k++) {
        const sample = (row, column) => part.position[3 * (row * 10 + column) + k]
        const center = cubic(station, 44, (y) => 0.5 * (sample(y, 0) + sample(y, 5)))
        const point = cubic(station, 44, (y) => cubic((10 * (i + phase)) / sides, 10, (x) => sample(y, x)))
        vertices.push(middle[k] + (center - middle[k]) * path + (point - center) * radius)
      }
      const a = j * sides + i,
        b = ((j + 1) % around) * sides + i,
        d = j * sides + ((i + sides - 1) % sides),
        c = ((j + 1) % around) * sides + ((i + sides - 1) % sides)
      idx.push(a, b, c, a, c, d)
    }
  }
  return { ...part, index: Uint32Array.from(idx), position: Float32Array.from(vertices) }
}

// The best of 64 shapes tried by the Gaussian process search in fit.mjs.
export const chainSettings = {radius: 1.031267, path: 1.011037, phase: 0.22976, spacing: 0.014644}
