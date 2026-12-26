// Fold a set of angled ridges into an alpine valley. Domain-warped noise breaks
// up the ridgelines. River, banks and pines share a single elevation function.
import { Mesh, seed, ease, scale, blend, normal, saturate, type V } from './mesh.ts'

function hash(x: number, y: number) {
  let s = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  s = Math.imul(s ^ (s >>> 13), 1274126177)
  return ((s ^ (s >>> 16)) >>> 0) / 2147483648 - 1
}
function noise(x: number, z: number) {
  const u = Math.floor(x),
    v = Math.floor(z),
    a = ease(0, 1, x - u),
    b = ease(0, 1, z - v)
  return (
    (1 - b) * ((1 - a) * hash(u, v) + a * hash(u + 1, v)) +
    b * ((1 - a) * hash(u, v + 1) + a * hash(u + 1, v + 1))
  )
}
function rough(x: number, z: number) {
  let r = 0,
    amp = 1
  for (let i = 0; i < 6; i++) {
    r += amp * (0.45 - Math.abs(noise(x, z)))
    const v = x
    x = x * 1.61 + z * 1.21 + 7.3
    z = z * 1.61 - v * 1.21 + 15.4
    amp *= 0.52
  }
  return r
}
function peak(x: number, z: number, h: number, wx: number, wz: number, lean: number) {
  const u = Math.abs(x - z * lean) * wx,
    v = Math.abs(z) * wz
  return h - Math.pow(Math.max(u, v) * 0.54 + Math.sqrt(u * u + v * v) * 0.46, 0.91)
}
const bed = (z: number) => 1.32 * Math.sin(z * 1.19 + 0.49) + 0.32 * Math.cos(z * 0.85) - 0.38 * z + 1.25
function elevation(x: number, z: number) {
  const t = x + 0.38 * noise(x * 0.44 + 33, z * 0.47) + 0.057 * noise(1.6 * x, 1.18 * z)
  const u = z + 0.32 * noise(x * 0.37 + 7, z * 0.49 + 7)
  const ridge = Math.max(
    peak(t, u + 4, 8.56, 1.26, 1.43, -0.35),
    peak(t + 1.05, u + 4.1, 7.37, 1.31, 1.52, -0.62),
    peak(t - 1.95, u + 4.5, 6.6, 1.16, 1.24, 0.61),
    peak(t + 3.36, u + 4.3, 5.52, 1.1, 1.35, -0.28),
    peak(t - 4.81, u + 5.5, 6.15, 1.25, 1.31, 0.45),
    peak(t + 7.35, u + 7.25, 4.92, 1.13, 1.12, -0.26),
    peak(t - 7.71, u + 5, 6.38, 1.3, 1.21, 0.04),
  )
  const bank = Math.abs(x - bed(z))
  const side = Math.min(2.8, Math.abs(x) * 0.24 + Math.max(0, z - 4) * 0.065)
  const knoll = -0.22 + noise(x * 0.35, z * 0.31) * 0.33 + 0.67 * noise(x * 0.18 + 15, z * 0.23 + 8)
  const base = Math.max(ridge - ease(-2.8, 2.0, z) * 1.7, side + knoll)
  const r = rough(0.65 * t + 0.18 * u, 0.49 * u + 17.7) + 0.35 * rough(0.37 * x, u * 0.22 + 11)
  const crag = base + r * (0.39 + ease(1, 6, base) * 0.86)
  const carved = Math.min(crag, 0.12 + bank * 0.27 + r * 0.32 + ease(1, 4, bank) * 3)
  const gorge = ease(-2.7, -0.25, z)
  const width =
    0.28 +
    0.27 * ease(0.7, 6, z) +
    0.32 * ease(0.92, 1.93, Math.abs(Math.cos(z * 1.19 + 0.49) * 1.58 - 0.38)) +
    0.09 * noise(z * 0.47, 3)
  const height = Math.max(0.23 + 0.04 * bank, carved) * (0.71 + 0.29 * ease(0.1, 3.5, bank))
  return crag * (1 - gorge) + gorge * (height * ease(width, width + 1.05, bank) - 0.071)
}
const blue: V = [83, 108, 127],
  ice: V = [233, 244, 254],
  red: V = [305, 51, 6],
  gold: V = [337, 163, 73]
function hue(a: V, b: V, c: V) {
  const n = normal(a, b, c)
  const high = ease(2.6, 8, a[1])
  const lit = saturate((n[0] * 0.92 + n[1] * 0.44 + n[2] * 0.14) * (n[1] > 0 ? 1 : -1))
  const fire =
    ease(4.4, 6.26, a[1] + lit * 1.2 + noise(a[0], a[2]) * 0.39) *
    (0.064 + lit * 1.25) *
    ease(-7.5, -1.3, a[0])
  const cold = blend(blue, ice, high * 0.5 + 0.39 * lit)
  const warm = blend(red, gold, lit * high * 0.95)
  const light =
    (0.165 + 1.33 * lit + 0.49 * high) * (0.56 + 0.5 * ease(-7, -1, a[0])) * (1 - 0.6 * ease(-1, 2.7, a[2]))
  return scale(blend(cold, warm, saturate(fire * 1.24)), light * (0.36 + 0.64 * ease(-10, -3, a[2])))
}

export function basin() {
  const m = new Mesh(334000),
    rnd = seed(4881)
  function grid(
    cols: number,
    rows: number,
    point: (i: number, j: number) => V,
    paint: (a: V, b: V, c: V) => V,
  ) {
    let line: V[] = []
    const face = (a: V, b: V, c: V) => m.tri(a, b, c, paint(a, b, c))
    for (let j = 0; j <= rows; j++) {
      const next: V[] = []
      for (let i = 0; i <= cols; i++) {
        const p = point((i + 0.62 * (rnd() - 0.5)) / cols, (j + 0.6 * (rnd() - 0.5)) / rows)
        next.push(p)
        if (i && j) {
          const a = line[i - 1],
            b = line[i],
            c = next[i - 1]
          if (rnd() > 0.5) {
            face(a, c, p)
            face(a, p, b)
          } else {
            face(a, c, b)
            face(b, c, p)
          }
        }
      }
      line = next
    }
  }
  grid(
    206,
    54,
    (i, j) => {
      const x = i * 76 - 43,
        z = -34 + j * 22
      return [
        x,
        2.05 +
          1.28 * rough(x * 0.22 + 9, z * 0.25) +
          1.7 * Math.sin(x * 0.49) * Math.sin(x * 0.12) +
          noise(0.08 * x, 0.13 * z),
        z,
      ]
    },
    (a) => scale([58, 99, 130], 0.11 + ease(0, 8, a[1]) * 0.48),
  )
  grid(
    417,
    279,
    (i, j) => {
      const z = -10.6 + j * 24.19,
        x = (i - 0.55) * (23 - z) * 1.23 * (1 + Math.pow(Math.abs(i - 0.55) * 2.16, 4) * 2.2)
      return [x, elevation(x, z), z]
    },
    hue,
  )
  grid(
    30,
    102,
    (i, j) => {
      const z = -0.91 + j * 14,
        x = bed(z) + 2.51 * (i - 0.5)
      return [x, 0.01 * Math.sin(35 * z + 1.5 * x) + 0.004 * noise(x * 3, z * 8), z]
    },
    (a) =>
      scale(
        blend([119, 93, 79], [366, 119, 31], ease(1.18, 0.06, Math.abs(a[0] - bed(a[2])))),
        (0.5 + rnd() * 1.24) * (0.55 + 0.6 * ease(-1, 2, a[2])),
      ),
  )
  function fir(x: number, y: number, z: number, h: number, r: number, bright: number) {
    const bark: V = [92, 74, 65]
    const tone = blend([109, 121, 129], [152, 197, 190], rnd())
    const sun = blend([188, 218, 222], [315, 125, 27], rnd() ** 1.4)
    const foot: V = [x, y - 0.08, z],
      top: V = [x, y + h, z]
    m.tri([x - h * 0.012, foot[1], z], [x + h * 0.012, foot[1], z], top, bark)
    const layers = h > 1 ? 13 : 6,
      sides = h > 1 ? 13 : 7
    for (let i = 0; i < layers; i++) {
      const t = i / layers
      const width = r * (1 - t * 0.87) * (0.78 + 0.36 * rnd())
      const f = 0.15 + t * 0.76
      const tip: V = [x, y + h * (i === layers - 1 ? 1 : f + 0.153), z]
      const off = rnd() * 6.28
      for (let k = 0; k < sides; k++) {
        const a = (k * 6.28) / sides + off
        const span = width * (0.66 + 0.62 * rnd())
        const point: V = [x + Math.cos(a) * span, y + h * (f - 0.078 * rnd()), z + Math.sin(a) * span]
        const d = a + (0.51 * 6.28) / sides
        const b: V = [x + Math.cos(d) * span * 0.45, point[1] + h * 0.056, z + Math.sin(d) * span * 0.45]
        const color = scale(
          blend(tone, sun, saturate(Math.cos(a) * 0.67 + t * 0.41)),
          bright * (0.2 + 0.62 * t + 0.5 * rnd()),
        )
        m.tri(tip, b, point, color)
        if (h > 1) {
          const joint = blend(tip, point, 0.57)
          const d2 = a - (0.39 * 6.28) / sides
          m.tri(
            joint,
            [x + Math.cos(d2) * span * 0.82, point[1] + h * 0.067, z + Math.sin(d2) * span * 0.89],
            b,
            scale(color, 0.81),
          )
        }
      }
    }
  }
  for (let k = 0; k < 2430; k++) {
    const x = rnd() * 22 - 12,
      z = rnd() * 11 - 1.4
    const y = elevation(x, z)
    if (y < 0.106 || y > 2.45 || noise(x * 0.8, z * 0.86) < -0.21) continue
    const h = (0.27 + rnd() ** 1.7 * 0.75) * (0.61 + 0.48 * ease(0.7, 5.5, z))
    fir(x, y, z, h, h * (0.117 + 0.104 * rnd()), 0.55 + 0.85 * rnd())
  }
  for (const [x, z, h] of [
    [4.36, 7.7, 3.54],
    [4.8, 7.65, 2.65],
    [3.5, 7.5, 2.09],
    [4.4, 6.7, 2.3],
    [5, 6.1, 1.95],
    [3.88, 6, 1.24],
    [3.7, 6.8, 1.51],
    [5.28, 6.42, 2.84],
    [-5.8, 7.36, 1.73],
    [-5.13, 7.45, 2.62],
    [-4.4, 7.2, 1.84],
    [-3.72, 6.56, 2.84],
    [-3.43, 5.91, 1.91],
    [-3.82, 5.65, 2.56],
    [-3.29, 6.44, 1.18],
    [-4.11, 6.8, 1.23],
    [-5.68, 7.03, 2.1],
    [-6.61, 6.6, 2],
  ]) {
    fir(x, elevation(x, z), z, h, h * 0.18, 0.93)
  }
  return m.finish()
}
