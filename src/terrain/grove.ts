// A windswept maple. Keep separate seeds for form and tessellation so switching
// resolution preserves the silhouette, root network and placement of boulders.
import {
  Mesh,
  add,
  sub,
  blend,
  scale,
  seed,
  unit,
  cross,
  normal,
  ease,
  saturate,
  tau,
  type V,
} from './mesh.ts'

type Knot = [number, number, number, number]
const point = (p: Knot): V => [p[0], p[1], p[2]]
type Rand = () => number

function spline(knots: Knot[], t: number) {
  const i = Math.max(0, Math.min(knots.length - 2, Math.floor(t))),
    u = t - i
  const a = knots[Math.max(0, i - 1)],
    b = knots[i],
    c = knots[i + 1],
    d = knots[Math.min(knots.length - 1, i + 2)]
  const sample = (j: number) =>
    b[j] +
    0.5 *
      u *
      (c[j] - a[j] + u * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + u * (-a[j] + 3 * b[j] - 3 * c[j] + d[j])))
  return [sample(0), sample(1), sample(2), sample(3)] as Knot
}

// Parallel transport keeps successive rings aligned around the curved spine.
function bough(mesh: Mesh, curve: Knot[], sides: number, split: number, shade: number) {
  const steps = split * (curve.length - 1)
  let ring: V[] = [],
    colors: V[] = [],
    spoke: V = [0.01, 0.04, 1]
  for (let s = 0; s <= steps; s++) {
    const t = s / split
    const k = spline(curve, t)
    const dir = unit(sub(point(spline(curve, t + 0.01)), point(spline(curve, t - 0.01))))
    const across = unit(cross(dir, spoke))
    spoke = cross(across, dir)
    const next: V[] = [],
      tones: V[] = []
    for (let i = 0; i < sides; i++) {
      const angle = (tau * i) / sides + t * 0.095
      const n = add(scale(across, Math.cos(angle)), scale(spoke, Math.sin(angle)))
      const grain = Math.sin(angle * 5 + t * 0.66) + 0.5 * Math.cos(angle * 11 - t * 0.4)
      const radius = k[3] * (1 + grain * 0.114 + 0.03 * Math.sin(i * 23 + s * 1.6))
      const p = add(point(k), scale(n, radius))
      const light = saturate(-n[0] * 0.74 + n[1] * 0.45 + n[2] * 0.32)
      const wood = blend([106, 137, 155], [298, 222, 156], light)
      next.push(p)
      tones.push(scale(wood, (0.69 + light * 0.59 + grain * 0.19) * shade))
    }
    if (s)
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        mesh.tri(ring[i], ring[j], next[i], colors[i], colors[j], tones[i])
        mesh.tri(next[i], next[j], ring[j], tones[i], tones[j], colors[j])
      }
    ring = next
    colors = tones
  }
}
const trunk: Knot[] = [
  [0.53, -0.21, 0.07, 0.59],
  [0.33, 0.13, 0.08, 0.473],
  [0.06, 0.47, 0.05, 0.337],
  [-0.1, 0.9, -0.035, 0.288],
  [0.03, 1.19, -0.104, 0.27],
  [0.45, 1.58, -0.23, 0.238],
  [0.62, 1.88, -0.16, 0.22],
  [0.53, 2.18, 0.045, 0.165],
  [0.17, 2.51, 0.13, 0.139],
  [-0.17, 2.68, 0.08, 0.107],
  [-0.44, 3.06, -0.13, 0.082],
  [-0.37, 3.47, -0.214, 0.044],
  [-0.69, 3.91, -0.3, 0.012],
]
const limbs: Knot[][] = [
  [
    [0.5, 1.74, -0.09, 0.143],
    [-0.09, 1.96, 0.14, 0.116],
    [-0.79, 1.9, 0.31, 0.092],
    [-1.15, 2.13, 0.44, 0.062],
    [-1.56, 2.24, 0.46, 0.058],
    [-2.09, 2.22, 0.57, 0.036],
    [-2.69, 2.44, 0.69, 0.009],
  ],
  [
    [-0.86, 1.93, 0.31, 0.065],
    [-1.22, 1.9, 0.58, 0.05],
    [-1.65, 1.64, 1.17, 0.034],
    [-2.36, 1.56, 1.21, 0.014],
  ],
  [
    [-0.22, 2.72, 0.08, 0.098],
    [-0.84, 2.78, 0.06, 0.076],
    [-1.43, 3.11, 0.1, 0.054],
    [-1.96, 3.06, 0.2, 0.038],
    [-2.27, 3.31, -0.26, 0.009],
  ],
  [
    [-1.45, 3.12, 0.1, 0.039],
    [-1.69, 3.53, -0.12, 0.024],
    [-1.99, 3.84, -0.08, 0.009],
  ],
  [
    [-0.4, 3.04, -0.12, 0.062],
    [-0.59, 3.5, 0.38, 0.041],
    [-1.01, 3.91, 0.68, 0.016],
  ],
  [
    [0.13, 2.46, 0.09, 0.114],
    [0.19, 2.91, -0.34, 0.085],
    [0.58, 3.27, -0.69, 0.051],
    [0.54, 3.76, -0.84, 0.031],
    [0.16, 4.11, -1.01, 0.008],
  ],
  [
    [-0.4, 3.37, -0.21, 0.052],
    [-0.19, 3.77, -0.48, 0.032],
    [-0.36, 4.2, -0.47, 0.013],
  ],
  [
    [0.57, 1.93, -0.12, 0.15],
    [0.91, 2.21, -0.39, 0.128],
    [1.48, 2.25, -0.4, 0.1],
    [1.97, 2.63, -0.35, 0.067],
    [2.52, 2.76, -0.06, 0.013],
  ],
  [
    [1.44, 2.23, -0.4, 0.073],
    [1.97, 2.06, -0.23, 0.049],
    [2.48, 2.03, 0.24, 0.036],
    [2.72, 2.23, 0.54, 0.009],
  ],
  [
    [0.89, 2.21, -0.39, 0.093],
    [1.19, 2.68, -0.3, 0.078],
    [1.04, 3.12, 0.2, 0.055],
    [1.39, 3.45, 0.52, 0.02],
  ],
  [
    [1.09, 3.02, 0.12, 0.043],
    [0.78, 3.49, 0.35, 0.023],
    [0.54, 3.83, 0.84, 0.012],
  ],
  [
    [0.44, 1.56, -0.21, 0.116],
    [0.26, 1.89, -0.78, 0.094],
    [-0.53, 2.09, -1.19, 0.066],
    [-1.49, 2.16, -1.53, 0.037],
    [-1.92, 2.52, -1.66, 0.009],
  ],
  [
    [0.19, 1.27, -0.24, 0.087],
    [0.48, 1.46, -0.95, 0.068],
    [0.96, 1.54, -1.33, 0.039],
    [1.46, 1.84, -1.45, 0.018],
  ],
  [
    [0.62, 1.9, -0.12, 0.09],
    [0.93, 1.9, 0.68, 0.07],
    [1.36, 1.74, 1.28, 0.036],
    [1.65, 2.06, 1.73, 0.014],
  ],
  [
    [0.36, 2.4, 0.08, 0.074],
    [0.28, 2.65, 0.58, 0.054],
    [0.05, 2.81, 1.03, 0.032],
    [-0.62, 2.86, 1.59, 0.009],
  ],
  [
    [-0.2, 2.7, 0.09, 0.083],
    [-0.88, 2.81, -0.44, 0.057],
    [-1.39, 2.69, -0.96, 0.039],
    [-2.12, 2.99, -1.31, 0.01],
  ],
  [
    [0.61, 3.27, -0.67, 0.053],
    [1.09, 3.4, -1.33, 0.038],
    [1.57, 3.26, -1.68, 0.019],
  ],
  [
    [-0.64, 1.92, 0.29, 0.057],
    [-0.93, 2.17, 0.93, 0.035],
    [-1.29, 2.31, 1.52, 0.009],
  ],
]

// Each terminal carries smaller twigs with folded leaves. Even a coarse view
// visits every leaf site, so the random sequence stays aligned between levels.
function spray(mesh: Mesh, leaf: Mesh, origin: V, width: number, spread: number, rnd: Rand, detail: number) {
  const tone = rnd()
  const orange = blend([274, 38, 13], [362, 112, 23], tone)
  const amber = blend([298, 76, 19], [385, 211, 103], tone)
  const n = 6 + Math.floor(rnd() * 6)
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n + rnd() * 0.65,
      r = width * (0.26 + 0.89 * rnd())
    const terminal = add(origin, [
      r * Math.cos(a) - 0.12,
      0.08 + rnd() * 0.34 + (0.8 - r / width) * 0.29,
      spread * r * Math.sin(a),
    ])
    const joint = add(blend(origin, terminal, 0.52), [0.09 * rnd() - 0.03, 0.1 * rnd() - 0.08, 0.07 * rnd()])
    const t: V = [95, 79, 61]
    mesh.tri(origin, add(joint, [0.017, 0.014, 0]), joint, t)
    mesh.tri(joint, add(joint, [0.009, 0.01, 0.008]), terminal, [168, 100, 47])
    const twigs = 4
    for (let b = 0; b < twigs; b++) {
      const u = a + 1.25 * b + rnd(),
        d = 0.19 + 0.28 * rnd()
      const here = add(terminal, [Math.cos(u) * d - 0.09, 0.19 * rnd() - 0.07, Math.sin(u) * d])
      mesh.tri(terminal, add(terminal, [0, 0.014, 0.005]), here, [175, 81, 25])
      const lighting = 0.86 + 0.42 * rnd() - 0.051 * here[0] + 0.12 * (here[1] - 2.7)
      const light = scale(blend(orange, amber, rnd()), lighting)
      for (let j = 0; j < 22; j++) {
        const ang = j * 2.399,
          offset = 0.265 * Math.sqrt(rnd())
        const base = add(here, [
          Math.cos(ang) * offset,
          (0.5 - rnd()) * 0.19 - 0.16 * offset,
          Math.sin(ang) * offset,
        ])
        const s = 0.062 + rnd() * 0.095
        const axis: V = [Math.cos(ang), rnd() * 1.5 - 0.95, Math.sin(ang)]
        const side: V = [-Math.sin(ang), rnd() - 0.5, Math.cos(ang)]
        const color = scale(light, 0.32 + rnd() * 0.96)
        if (j >= [5, 11, 22][detail]) continue
        const size = s * [1.52, 1.16, 1][detail]
        const mid = add(base, scale(axis, size * 0.56)),
          tip = add(base, scale(axis, size * 1.29))
        const l = add(mid, scale(side, -size * 0.57)),
          q = add(mid, scale(side, size * 0.58))
        leaf.tri(l, base, tip, color)
        if (detail > 0) leaf.tri(tip, q, base, scale(color, 0.81))
        if (detail === 2) leaf.tri(l, add(tip, scale(side, -size * 0.43)), mid, scale(color, 0.66))
      }
    }
  }
}
function ledge(x: number, z: number) {
  const a = Math.atan2(z, x)
  const d =
    Math.sqrt((x * 0.37) ** 2 + (z * 0.48) ** 2) * (1 + 0.07 * Math.sin(5 * a) + 0.047 * Math.sin(11 * a))
  return (
    0.115 +
    0.054 * Math.sin(x * 6 + z) * Math.cos(3 * z) +
    0.05 * Math.sin(x + z * 2.14) -
    0.31 * d * d -
    0.32 * ease(0.22, 0.86, d)
  )
}
function rocks(m: Mesh, rnd: Rand, detail: number) {
  const grain = seed(4931)
  function chunk(p: V, r: V, steps: number, rings: number, dim: number) {
    const start = rnd() * 6.28,
      skew = rnd() - 0.5,
      fall = (rnd() - 0.57) * 0.84
    let line: V[] = []
    const face = (a: V, b: V, c: V) => {
      const n = normal(a, b, c)
      const l = saturate(n[0] * -0.54 + n[1] * 0.89 + n[2] * 0.33)
      const light = (0.34 + l * 0.77) * dim * (0.37 + 0.63 * ease(-1.8, -0.35, a[1]))
      m.tri(a, b, c, scale(blend([74, 101, 128], [170, 200, 215], l), light))
    }
    for (let i = 0; i <= rings; i++) {
      const v = i / rings,
        k = v * Math.PI
      const next: V[] = []
      for (let j = 0; j < steps; j++) {
        const angle = start + (j * tau) / steps + (0.25 * Math.sin(i * 0.72 + j * 3.2)) / steps
        const radius = Math.sin(k) ** 0.76 * (0.95 + 0.094 * Math.sin(angle * 5) + 0.16 * grain())
        const q = add(p, [
          r[0] * (Math.cos(angle) * radius + skew * (v - 0.5)),
          r[1] *
            (Math.sign(Math.cos(k)) * Math.abs(Math.cos(k)) ** 0.6 +
              (0.34 * (grain() - 0.5) + fall * Math.cos(angle)) * radius),
          r[2] * Math.sin(angle) * radius,
        ])
        next.push(q)
      }
      if (i)
        for (let j = 0; j < steps; j++) {
          const k = (j + 1) % steps
          if (i > 1) face(line[j], line[k], next[j])
          if (i < rings) face(next[j], line[k], next[k])
        }
      line = next
    }
  }
  const steps = [18, 38, 72][detail]
  chunk([0.03, -0.935, 0.02], [1.98, 0.85, 1.71], steps, steps >> 1, 0.74)
  for (let i = 0; i < 28; i++) {
    const a = i * 2.39996,
      d = 0.41 + Math.sqrt(rnd()) * 0.69
    const x = Math.cos(a) * 2.04 * d,
      z = Math.sin(a) * 1.54 * d
    const t = 0.33 + rnd() * 0.49,
      h = 0.26 + rnd() * 0.63
    chunk([x, ledge(x, z) - h * 0.84, z], [t, h, t * 0.95], [5, 9, 18][detail], [4, 6, 10][detail], 0.92)
  }
  for (const [x, y, z, r, h] of [
    [1.77, -0.65, -0.61, 0.72, 1.18],
    [1.52, -0.64, -1.14, 0.88, 0.89],
    [1.89, -0.91, 0.14, 0.61, 0.78],
    [-1.82, -0.65, 0.44, 0.78, 0.59],
    [-2.15, -0.64, -0.42, 0.64, 0.91],
    [-1.6, -0.42, -0.82, 0.57, 0.94],
    [0.26, -0.94, 1.23, 0.86, 0.89],
    [-0.88, -0.77, 1.29, 0.61, 0.48],
  ]) {
    chunk([x, y, z], [r, h, r * 0.73], [6, 13, 18][detail], [5, 8, 12][detail], 0.87)
  }
  for (let i = 0; i < 121; i++) {
    const a = i * 2.39996,
      d = 0.35 + Math.sqrt(rnd()) * 0.68
    const x = Math.cos(a) * 2.03 * d,
      z = Math.sin(a) * 1.64 * d
    const t = 0.036 + rnd() * 0.138
    chunk([x, ledge(x, z) - t * 0.75, z], [t, t * 0.79, t * 0.81], detail === 2 ? 6 : 4, 3, 0.94)
  }
}

export type Layer = 'all' | 'structure' | 'leaves' | 'wood' | 'stone'
export function grove(detail = 2, layer: Layer = 'all') {
  const ground = new Mesh([4100, 8900, 23600][detail]),
    tree = new Mesh([5000, 10700, 21300][detail]),
    red = new Mesh([6300, 27500, 82400][detail])
  const rnd = seed(3527)
  rocks(ground, seed(493), detail)
  bough(tree, trunk, [6, 13, 22][detail], [2, 3, 5][detail], 1.12)
  for (let i = 0; i < 20; i++) {
    const a = i * 2.39996,
      d = 0.8 + rnd() * 1.6
    const path: Knot[] = []
    for (let j = 0; j < 9; j++) {
      const f = j / 8,
        w = a + 0.18 * Math.sin(j * 0.94 + a)
      const x = 0.32 - 0.25 * (1 - f) ** 2 + Math.cos(w) * d * f,
        z = Math.sin(w) * d * f + 0.03
      const h = ledge(x, z) + 0.46 * (1 - f) ** 4 + 0.04 * Math.sin(j * 1.14 + a) + 0.034
      path.push([x, h, z, 0.159 * (1 - f) ** 1.62 + 0.009])
    }
    bough(tree, path, [4, 6, 9][detail], detail + 1, 1.03)
  }
  for (const limb of limbs) {
    bough(tree, limb, [4, 7, 11][detail], detail + 2, 1)
    const end = point(limb[limb.length - 1])
    spray(tree, red, end, 0.62 + rnd() * 0.29, 0.9, rnd, detail)
    for (let i = 0; i < 3; i++) {
      const base = point(spline(limb, (limb.length - 1) * (0.54 + 0.135 * i)))
      const a = rnd() * 6.28,
        t = rnd() * 0.31 + 0.31
      const tip = add(base, [Math.cos(a) * t - 0.11, 0.38 + rnd() * 0.34, Math.sin(a) * t])
      bough(
        tree,
        [
          [...base, 0.028],
          [...add(blend(base, tip, 0.53), [0.047, -0.089, 0.06]), 0.022],
          [...tip, 0.006],
        ],
        3 + detail,
        detail + 1,
        0.86,
      )
      if (i === 0) spray(tree, red, tip, 0.38, 0.94, rnd, detail)
    }
  }
  const grass = seed(261),
    blades = seed(3261)
  for (let k = 0; k < 310; k++) {
    const a = k * 2.4,
      r = 0.26 + grass() * 0.73
    const x = Math.cos(a) * 1.95 * r,
      z = Math.sin(a) * 1.69 * r
    const h = 0.1 + 0.31 * grass() ** 3
    const base: V = [x, ledge(x, z) - 0.059, z]
    for (let b = 0; b < [2, 5, 11][detail]; b++) {
      const w = b * 2.4 + k,
        d = 0.28 + blades() * 0.31
      const color = scale(blend([89, 137, 145], [193, 183, 103], blades() * 0.8), 0.38 + 0.69 * blades())
      const tip = add(base, [h * Math.cos(w) * d, h * (0.58 + blades() * 0.75), h * Math.sin(w) * d])
      ground.tri(base, add(base, [0.025 * Math.cos(w + 1), 0, 0.02 * Math.sin(w + 1)]), tip, color)
    }
  }
  const layers = { stone: ground.finish(), wood: tree.finish(), leaves: red.finish() }
  if (layer !== 'all' && layer !== 'structure') return layers[layer]
  const triangles =
    layers.stone.triangles + layers.wood.triangles + (layer === 'all' ? layers.leaves.triangles : 0)
  const vertices = new Float32Array(triangles * 18)
  vertices.set(layers.stone.vertices)
  vertices.set(layers.wood.vertices, layers.stone.vertices.length)
  if (layer === 'all')
    vertices.set(layers.leaves.vertices, layers.stone.vertices.length + layers.wood.vertices.length)
  return { vertices, triangles }
}
