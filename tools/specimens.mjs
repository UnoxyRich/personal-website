// The leaf blades are native Blender objects, with welded Venation UV seams.
// Build two index buffers over a shared compact vertex pool. No texture or
// transform upload is required when the player changes graphics settings.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { PNG } from 'pngjs'
import { MeshoptSimplifier as mesh } from 'meshoptimizer'
await mesh.ready
const [source, bakes, destination] = process.argv.slice(2)
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const list = read(join(source, 'index.json'))
const light = PNG.sync.read(readFileSync(join(bakes, '02', 'foliage.png')))
const [l, r, b, t] = read(join(bakes, '02', 'foliage.json'))
const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const parts = []
let cursor = 0
function add(values) {
  const data = Buffer.from(values.buffer, values.byteOffset, values.byteLength)
  const pad = Buffer.alloc(-data.byteLength & 3)
  const offset = cursor
  parts.push(data, pad)
  cursor += data.byteLength + pad.byteLength
  return offset
}
// Capture four quadrants of illumination on the physical blade. They stay
// attached to that leaf when it flexes or another branch moves in front.
function lights(m) {
  const samples = []
  for (const x of [0.033, 0.006, 0.012, 0.012]) {
    const y = samples.length === 6 ? -0.019 : samples.length === 9 ? 0.019 : 0
    const local = (i) => m[4 * i] * x + m[4 * i + 1] * y + m[4 * i + 3]
    const z = -local(2)
    const u = (local(0) / z - l) / (r - l)
    const v = (t - local(1) / z) / (t - b)
    const extent = (Math.hypot(m[0], m[4], m[8]) * 0.007 * light.width) / (z * (r - l))
    let w = 0,
      red = 0,
      g = 0,
      blue = 0
    for (let j = 0; j < 25; j++) {
      const a = clamp(Math.round(u * light.width + ((j % 5) - 2) * extent * 0.54), 0, light.width - 1)
      const c = clamp(
        Math.round(v * light.height + (Math.floor(j / 5) - 2) * extent * 0.54),
        0,
        light.height - 1,
      )
      const k = (c * light.width + a) * 4
      const [R, G, B] = light.data.subarray(k, k + 3)
      const weight = 0.055 + clamp((R - 0.41 * G - 0.63 * B) / 68, 0, 1) ** 2
      red += R * weight
      g += G * weight
      blue += B * weight
      w += weight
    }
    const a = red / w,
      c = g / w,
      d = blue / w
    const e = clamp((a - 0.32 * c - 0.68 * d) / 66, 0, 1)
    samples.push(
      clamp(a * (0.76 + 0.32 * e) + 5, 17, 255),
      clamp(c * (0.27 + 0.74 * e) + 1, 2, 255),
      clamp(d * (0.34 + 0.61 * e), 3, 255),
    )
  }
  return samples
}
const totals = { before: 0, after: 0, low: 0, instances: 0 }
const shapes = list.map(({ key, tier, vertices, triangles, count }) => {
  const data = readFileSync(join(source, key + '.bin'))
  const sourceVerts = new Float32Array(data.buffer, data.byteOffset, vertices * 8)
  const indices = new Uint32Array(data.buffer, data.byteOffset + 32 * vertices, triangles * 3)
  const placements = new Float32Array(
    data.buffer,
    data.byteOffset + 32 * vertices + 12 * triangles,
    count * 15,
  )
  const positions = new Float32Array(vertices * 3),
    attributes = new Float32Array(vertices * 5)
  for (let i = 0; i < vertices; i++) {
    positions.set(sourceVerts.subarray(8 * i, 8 * i + 3), 3 * i)
    attributes.set(sourceVerts.subarray(8 * i + 3, 8 * i + 8), i * 5)
  }
  const budgets = { Specimen: [1610, 332], Garden: [394, 111], Crown: [184, 77] }[tier]
  function simplify(input, goal) {
    const [out] = mesh.simplifyWithAttributes(
      input,
      positions,
      3,
      attributes,
      5,
      [0.032, 0.029, 0.003, 0.003, 0.003],
      null,
      goal * 3,
      0.075,
      ['RegularizeLight'],
    )
    return out
  }
  const full = simplify(indices, budgets[0]),
    small = simplify(full, budgets[1])
  const [lookup, n] = mesh.compactMesh(full)
  const xyz = new Int16Array(3 * n),
    uv = new Uint16Array(2 * n),
    normal = new Int8Array(3 * n)
  lookup.forEach((j, i) => {
    if (j === 0xffffffff) return
    for (let k = 0; k < 3; k++) {
      xyz[j * 3 + k] = Math.round(clamp(positions[3 * i + k] / 0.064, -1, 1) * 32767)
      normal[j * 3 + k] = Math.round(attributes[i * 5 + 2 + k] * 127)
    }
    for (let k = 0; k < 2; k++) uv[j * 2 + k] = Math.round(attributes[i * 5 + k] * 65535)
  })
  if (!small.length || n > 65534) throw Error('Invalid specimen ' + key)
  const transforms = new Float32Array(count * 12)
  const tint = new Uint8Array(count * 12)
  for (let n = 0; n < count; n++) {
    const props = placements.subarray(n * 15, n * 15 + 15)
    transforms.set(props.subarray(0, 12), n * 12)
    tint.set(lights(props), n * 12)
  }
  totals.instances += count
  totals.before += triangles * count
  totals.after += (full.length * count) / 3
  totals.low += (small.length * count) / 3
  return {
    n,
    count,
    points: add(xyz),
    uv: add(uv),
    normal: add(normal),
    matrices: add(transforms),
    tints: add(tint),
    full: add(Uint16Array.from(full)),
    low: add(Uint16Array.from(small, (i) => lookup[i])),
    size: full.length,
    budget: small.length,
  }
})
const info = Buffer.from(JSON.stringify({ version: 1, shapes, totals }))
const size = Buffer.alloc(4)
size.writeUInt32LE(info.length)
const payload = gzipSync(Buffer.concat([size, info, Buffer.alloc(-info.length & 3), ...parts]), { level: 9 })
writeFileSync(join(destination, 'acer.kyo'), payload)
console.log(shapes.length, payload.length, totals)
