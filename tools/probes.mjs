// Bake occlusion into the alpha channel of four *object-space* light maps.
// A shader can reject a sample behind a handle, around a rim, or inside a
// fold. The browser only has to draw the original geometry once.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

function depthField(model, subject, basis, size) {
  const { low, step, pos, idx } = model
  const { center, span } = subject
  const points = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 3) {
    const x = (low[0] + step[0] * pos[i] - center[0]) / span
    const y = (low[1] + step[1] * pos[i + 1] - center[1]) / span
    const z = (low[2] + step[2] * pos[i + 2] - center[2]) / span
    const proj = ([a, b, c]) => a * x + b * y + c * z
    points[i] = (0.5 + proj(basis[0])) * size - 0.5
    points[i + 1] = (0.5 - proj(basis[1])) * size - 0.5
    points[i + 2] = 0.5 + proj(basis[2])
  }
  const depth = new Float32Array(size * size)
  for (let k = 0; k < idx.length; k += 3) {
    const a = 3 * idx[k],
      b = 3 * idx[k + 1],
      c = 3 * idx[k + 2]
    const x = points[a],
      y = points[a + 1],
      z = points[a + 2]
    const bx = points[b] - x,
      by = points[b + 1] - y
    const cx = points[c] - x,
      cy = points[c + 1] - y
    const det = bx * cy - by * cx
    if (Math.abs(det) < 1e-6) continue
    const left = Math.max(0, Math.ceil(x + Math.min(0, bx, cx)))
    const right = Math.min(size - 1, Math.floor(x + Math.max(0, bx, cx)))
    const top = Math.max(0, Math.ceil(y + Math.min(0, by, cy)))
    const bottom = Math.min(size - 1, Math.floor(y + Math.max(0, by, cy)))
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const u = ((i - x) * cy - (j - y) * cx) / det
        const v = ((j - y) * bx - (i - x) * by) / det
        if (u < 0 || v < 0 || u + v > 1) continue
        const d = z + u * (points[b + 2] - z) + v * (points[c + 2] - z)
        const pixel = j * size + i
        depth[pixel] = Math.max(depth[pixel], d)
      }
    }
  }
  return depth
}

// Pad the samples into the empty texels so bilinear filtering never pulls
// black into the edge of the thin leaf tips and the curved brass hoops.
function pad(data, width, count) {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4)
  let front = []
  for (let i = 0; i < pixels.length; i++) {
    if (!data[4 * i + 3]) {
      pixels[i] = 0
      continue
    }
    if ([i - 1, i + 1, i - width, i + width].some((p) => !data[4 * p + 3])) front.push(i)
  }
  for (let r = 0; r < count; r++) {
    const next = []
    for (const i of front) {
      for (const j of [i - 1, i + 1, i - width, i + width]) {
        if (j < 0 || j >= pixels.length || pixels[j] || Math.abs((i % width) - (j % width)) > 1) continue
        next.push(j)
        pixels[j] = pixels[i]
      }
    }
    front = next
  }
}

export function probes(key, dir, out, model, subject) {
  const sources = subject.axes.map((basis, i) => {
    const file = PNG.sync.read(readFileSync(join(dir, 'light-' + i + '.png')))
    const { data, width, height } = file
    if (width !== height) throw Error('Expected square projection')
    const depth = depthField(model, subject, basis, width)
    for (let j = 0; j < depth.length; j++) {
      const a = 4 * j + 3
      data[a] = data[a] > 77 && depth[j] > 0 ? Math.min(255, Math.round(depth[j] * 255)) : 0
    }
    pad(data, width, 9)
    return file
  })
  const size = sources[0].width
  const atlas = new PNG({ width: 2 * size, height: 2 * size })
  for (let i = 0; i < 4; i++)
    PNG.bitblt(sources[i], atlas, 0, 0, size, size, (i % 2) * size, Math.floor(i / 2) * size)
  const file = join(dir, 'surface.png')
  writeFileSync(file, PNG.sync.write(atlas))
  for (const [tier, extent, q] of [
    ['', 2048, 93],
    ['compact', 1152, 88],
    ['preview', 512, 83],
  ]) {
    mkdirSync(join(out, tier), { recursive: true })
    execFileSync('cwebp', [
      '-quiet',
      '-sharp_yuv',
      '-m',
      '5',
      '-q',
      String(q),
      '-alpha_q',
      '90',
      '-resize',
      String(extent),
      '0',
      file,
      '-o',
      join(out, tier, key + '-light.webp'),
    ])
  }
}
