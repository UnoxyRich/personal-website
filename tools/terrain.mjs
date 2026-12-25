// Compact the actual meshes, then bake light onto individual instances.
// Leaf positions and bases are independent of the camera used to observe them.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { PNG } from 'pngjs'
import { reduce } from './mesh.mjs'
import { probes } from './probes.mjs'
const [raw, bakes, canopy, destination, ...keys] = process.argv.slice(2)
mkdirSync(destination, { recursive: true })
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))

function tint(inputs, indices, stride, light, bounds, main) {
  const { width, height, data } = light
  const [l, r, b, t] = bounds
  const output = new Uint8Array(indices.length * 3)
  let k = 0
  for (const i of indices) {
    const root = i * stride
    const x = inputs[root] + 0.36 * inputs[root + 3] + (main ? 0.798 : 0)
    const y = inputs[root + 1] + 0.36 * inputs[root + 4] + (main ? 0.288 : 0)
    const z = -(inputs[root + 2] + 0.36 * inputs[root + 5] - (main ? 4.78 : 0))
    const u = clamp((x / z - l) / (r - l))
    const v = clamp((t - y / z) / (t - b))
    const radius = clamp(
      (0.215 * Math.hypot(inputs[root + 3], inputs[root + 4], inputs[root + 5]) * width) / (z * (r - l)),
      1,
      9,
    )
    const green = inputs[root + 9] === 3
    const gold = inputs[root + 9] === 1
    let red = 0,
      g = 0,
      blue = 0,
      weight = 0
    for (let j = 0; j < 9; j++) {
      const ix = clamp(Math.floor(u * width + ((j % 3) - 1) * radius), 0, width - 1)
      const iy = clamp(Math.floor(v * height + (Math.floor(j / 3) - 1) * radius), 0, height - 1)
      const o = 4 * (ix + iy * width)
      const a = data[o],
        b = data[o + 1],
        c = data[o + 2]
      const w = green ? 1 + clamp((b - a) / 25) * 1.5 : 0.15 + clamp((a - 0.66 * c - 0.34 * b) / 59) * 2.3
      red += a * w
      g += b * w
      blue += c * w
      weight += w
    }
    red /= weight
    g /= weight
    blue /= weight
    const variation = 1 + 0.2 * Math.sin(i * 23.713 + 17.2)
    if (!green) {
      // Preserve a pigment through backlit gaps without baking the blue
      // sky onto the underside of a moving leaf.
      const direct = clamp((red - blue * 0.65 - g * 0.35) / 46)
      red = clamp(red * variation + 9 + (0.08 * blue + 6) * (1 - direct), 21, 255)
      g = g * (1 - 0.63 * (1 - direct)) + red * (gold ? 0.12 : 0.026)
      blue = blue * (0.42 + 0.58 * direct)
      if (gold) g = Math.max(g, 0.23 * red)
    } else {
      red = clamp(red * 0.6, 4, 68)
      g = clamp(g * 0.7 + 8, 8, 86)
      blue = clamp(blue * 0.55 + 5, 9, 72)
    }
    for (const value of [red, g, blue]) output[k++] = clamp(Math.round(value), 0, 255)
  }
  return output
}

function instances(key, directory, cluster, frame, light, bounds, store) {
  const { kind, count, original } = cluster
  const source = readFileSync(join(directory, kind + '.f32'))
  const p = new Float32Array(source.buffer, source.byteOffset, source.byteLength / 4)
  const stride = 10
  if (p.length !== count * stride) throw Error(kind + ' leaf count')
  // Sort by projected extent so resolution and geometry density can be
  // changed without bringing a second copy of the canopy into GPU memory.
  const size = Array.from({ length: count }, (_, i) => {
    const n = i * stride
    return (
      Math.hypot(p[n + 3], p[n + 4], p[n + 5]) /
      ((key === '03' ? 4.78 : 0) - p[n + 2]) /
      (frame[1] - frame[0])
    )
  })
  const order = Uint32Array.from(size, (_, i) => i).sort((a, b) => size[b] - size[a])
  const cap = kind === 'maple' ? 52000 : key === '03' ? count : key === '09' ? 34000 : 12700
  const selection = order.slice(0, cap)
  const low = [Infinity, Infinity, Infinity],
    high = low.map((v) => -v)
  const axes = []
  for (const i of selection) {
    for (let j = 0; j < 3; j++) {
      low[j] = Math.min(low[j], p[stride * i + j])
      high[j] = Math.max(high[j], p[stride * i + j])
    }
    for (let j = 3; j < 9; j++) axes.push(Math.abs(p[i * stride + j]))
  }
  const step = low.map((v, j) => (high[j] - v) / 65535 || 1)
  const scale = new Float32Array(axes).sort()[Math.floor(axes.length * 0.9998)] / 127
  const roots = new Uint16Array(selection.length * 3)
  const orientations = new Int8Array(selection.length * 6)
  let k = 0
  for (const i of selection) {
    for (let j = 0; j < 3; j++) roots[k * 3 + j] = Math.round((p[i * stride + j] - low[j]) / step[j])
    for (let j = 0; j < 6; j++)
      orientations[k * 6 + j] = clamp(Math.round(p[i * stride + 3 + j] / scale), -127, 127)
    k++
  }
  const color = tint(p, selection, stride, light, bounds, key === '03')
  return {
    kind,
    count: selection.length,
    original,
    low,
    step,
    scale,
    offset: store(roots),
    axes: store(orientations),
    rgb: store(color),
  }
}
for (const key of keys) {
  const dir = join(raw, key),
    lit = join(bakes, key)
  const { frame, objects, fans } = read(join(dir, 'scene.json'))
  const photo = key === '03' ? canopy : join(lit, 'foliage.png')
  const gate = key === '03' ? [-0.625, 0.625, -0.390625, 0.390625] : read(join(lit, 'foliage.json'))
  const light = PNG.sync.read(readFileSync(photo))
  const chunks = []
  let cursor = 0
  const store = (values) => {
    const offset = cursor
    const block = Buffer.from(values.buffer, values.byteOffset, values.byteLength)
    const pad = Buffer.alloc(-values.byteLength & 3)
    chunks.push(block, pad)
    cursor += block.length + pad.length
    return offset
  }
  const layers = fans.map((cluster) => instances(key, dir, cluster, frame, light, gate, store))
  const subject = key === '03' ? undefined : read(join(lit, 'subject.json'))
  if (subject && objects.filter((group) => group.name === subject.name).length !== 1)
    throw Error('Expected one ' + subject.name + ' in ' + key)
  const shapes = objects.map((group) => {
    const model = reduce(dir, group)
    const { name, low, step, pos, idx } = model
    if (name === subject?.name) probes(key, lit, destination, model, subject)
    return {
      name,
      layer: group.layer,
      low,
      step,
      count: pos.length / 3,
      size: idx.length,
      input: group.source ?? group.parts.reduce((s, [, n]) => s + n, 0),
      offset: store(pos),
      start: store(idx),
    }
  })
  if (subject) {
    // Store only one rest shape per view. Either neighbour can reuse it
    // as the start or end of a single connected indexed surface.
    const bytes = readFileSync(join(dir, 'contour.f32'))
    const src = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
    if (src.length !== 49 * (168 + 8) * 3) throw Error('Unexpected contour size in ' + key)
    const low = [Infinity, Infinity, Infinity],
      high = low.map(() => -Infinity)
    src.forEach((v, i) => {
      low[i % 3] = Math.min(low[i % 3], v)
      high[i % 3] = Math.max(high[i % 3], v)
    })
    const step = low.map((v, i) => (high[i] - v) / 65535)
    const coords = Uint16Array.from(src, (v, i) => Math.round((v - low[i % 3]) / step[i % 3]))
    subject.contour = { low, step, offset: store(coords), count: coords.length / 3 }
  }
  const room = existsSync(join(lit, 'room.json')) ? read(join(lit, 'room.json')) : gate
  const sky = key === '03' ? frame : read(join(lit, 'sky.json'))
  const info = Buffer.from(JSON.stringify({ version: 1, shapes, frame, sky, room, plants: layers, subject }))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(info.length)
  const data = gzipSync(Buffer.concat([size, info, Buffer.alloc(-info.length & 3), ...chunks]), { level: 8 })
  writeFileSync(join(destination, key + '.kyo'), data)
  console.log(
    key,
    data.length,
    shapes.map((s) => s.name + ' ' + s.size / 3).join(', '),
    layers.map((l) => l.kind + ' ' + l.count),
  )
}
