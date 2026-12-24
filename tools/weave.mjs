// The Acer blade and wagasa have unrelated indices. Build a single connected
// surface in their common polar domain. The shared radial seams of the seven
// lobes line up with the 42 original ribs (six per lobe).
const along = 216
const across = 20
const seam = 65 / along
const sectors = 7
const rays = 336
const offset = 56 // match the original parasol's first pleat to the petiole
const point = (array, i) => array.subarray(i * 3, i * 3 + 3)
const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

function readBlade({ position, uv, index }) {
  const valence = new Uint16Array(position.length / 3)
  for (const v of index) valence[v]++
  const tips = Array.from(valence.keys()).filter((i) => valence[i] > 15)
  if (tips.length !== 8 || tips[0] !== 0) throw Error('Expected a petiole and seven tips')
  const strips = []
  for (let k = 0; k < sectors; ++k) {
    const strip = Array.from({ length: along + 1 }, () => Array(across + 1))
    strip[0].fill(point(position, 0))
    strip[along].fill(point(position, tips[k + 1]))
    // The supplied Venation UV atlas repeats four quadrants. Each joined
    // edge is written once, in the next lobe's texture coordinates.
    const column = Array.from({ length: across }, (_, i) => uv[2 * (i + 1) + 1])
    column.push(0.497)
    for (let j = tips[k] + 1; j < tips[k + 1]; ++j) {
      const u = uv[j * 2] % 0.5
      const v = uv[j * 2 + 1] % 0.5
      const row = Math.round(((u - 0.001) * along) / 0.498)
      const sample = column.findIndex((x) => Math.abs(x - v) < 0.001)
      if (row < 1 || row >= along || sample < 0) continue
      const col = sample === 0 && k < 6 && row <= 65 && (k > 0 || strip[row][0]) ? across : sample
      strip[row][col] = point(position, j)
    }
    for (let y = 1; y < along; ++y) {
      if (k > 0 && y <= 65) strip[y][0] = strips[k - 1][y][across]
      // Mend the small insect bite in the upper right lobe so the paper
      // is continuous right through the fold.
      for (let x = 0; x <= across; ++x) {
        if (strip[y][x]) continue
        let next = y + 1
        while (!strip[next][x]) next++
        strip[y][x] = mix(strip[y - 1][x], strip[next][x], 1 / (next - y + 1))
      }
    }
    strips.push(strip)
  }
  return (k, t, q) => {
    const s = strips[k]
    const y = clamp(t * along, 0, along)
    const x = clamp(((1 + q) * across) / 2, 0, across)
    const i = Math.min(Math.floor(x), across - 1)
    const j = Math.min(Math.floor(y), along - 1)
    return mix(mix(s[j][i], s[j][i + 1], x - i), mix(s[j + 1][i], s[j + 1][i + 1], x - i), y - j)
  }
}

export function weave(blade, paper) {
  const leaf = readBlade(blade)
  const position = [],
    destination = [],
    param = [],
    index = []
  const radii = Array.from({ length: 18 }, (_, i) => {
    const p = point(paper.position, i * rays)
    return Math.hypot(p[0], p[1])
  })
  const edge = radii.at(-1)
  function wagasa(a, r) {
    const x = (rays * a + offset) % rays
    const u = Math.floor(x)
    const v = (u + 1) % rays
    const ring = (j) => mix(point(paper.position, j * rays + u), point(paper.position, j * rays + v), x - u)
    const d = r * edge
    if (d <= radii[0]) return mix([0, 0, 0.506], ring(0), d / radii[0])
    let j = 1
    while (j < 17 && radii[j] < d) j++
    return mix(ring(j - 1), ring(j), (d - radii[j - 1]) / (radii[j] - radii[j - 1]))
  }
  // Retain every pleat and authored ring. Denser sampling at the rim
  // preserves the outline of the serrated edges when viewed up close.
  const distances = new Set(radii.map((r) => r / edge))
  for (let i = 1; i < 20; i++) distances.add(i / 20)
  for (let i = 1; i < 9; i++) distances.add(1 - i / 120)
  let previous = 0,
    count = 1
  position.push(...leaf(0, 0, 0))
  destination.push(0, 0, 0.506)
  param.push(0, 0.5, 0, 0.5)
  for (const r of [...distances].sort((a, b) => a - b)) {
    const start = position.length / 3
    const n = rays * (r > 0.986 ? 6 : r > 0.93 ? 3 : r > 0.72 ? 2 : 1)
    for (let i = 0; i < n; ++i) {
      const a = i / n
      const k = Math.floor(a * sectors)
      const side = (a * sectors - k) * 2 - 1
      const s = (k === 0 && side < 0) || (k === 6 && side > 0) ? 0 : seam
      const t = r * (1 - (1 - s) * Math.abs(side))
      const q =
        t <= s ? (side * r * s) / Math.max(0.000001, t) : (side * r * (1 - s)) / Math.max(0.000001, 1 - t)
      position.push(...leaf(k, t, q))
      destination.push(...wagasa(a, r))
      param.push(t, clamp((q + 1) / 2, 0, 1), r, a)
    }
    // Stitch successive, sometimes differently sampled rings by angle.
    for (let i = 0, j = 0; i < n || j < count; ) {
      const inside = previous + (j % count)
      const outside = start + (i % n)
      if ((i + 1) * count <= (j + 1) * n) {
        index.push(inside, outside, start + (++i % n))
      } else {
        if (count > 1) index.push(inside, outside, previous + ((j + 1) % count))
        j++
      }
    }
    previous = start
    count = n
  }
  const veins = []
  for (let k = 0; k < 7; k++) {
    for (let j = 0; j <= 48; j++) veins.push(...leaf(k, j / 48, 0))
  }
  return {
    position: new Float32Array(position),
    target: new Float32Array(destination),
    index: new Uint32Array(index),
    parameters: new Float32Array(param),
    veins: new Float32Array(veins),
  }
}
