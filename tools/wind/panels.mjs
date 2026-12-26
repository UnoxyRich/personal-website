// The files are the evidence behind the viewer. Each horizontal panel is an
// RGB copy of an actual Unity capture, including repeated reference images.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

export const arms = ['windFade', 'windCut', 'narrow', 'indexed', 'repeat']
export const centers = [112, 177, 543, 608]
const steps = (count, start = 0) => Array.from({ length: count }, (_, i) => start + i)
export const paths = {
  sweep: { width: 960, frames: steps(67), labels: arms.slice(0, 4) },
  return: { width: 1280, frames: centers.flatMap((n) => steps(9, n - 4)), labels: arms },
}
export const frameName = (n) => String(n).padStart(3, '0') + '.png'
export const height = 540

export function pack(path, input, root) {
  const { frames, width, labels } = paths[path]
  const dir = join(root, path)
  mkdirSync(dir, { recursive: true })
  for (const frame of frames) {
    const name = frameName(frame)
    const panel = new PNG({ width: labels.length * width, height })
    for (const [j, label] of labels.entries()) {
      const source = PNG.sync.read(readFileSync(join(input, label + '_' + name)))
      assert.deepEqual([source.width, source.height], [width, height])
      for (let y = 0; y < height; y++) {
        source.data.copy(panel.data, (y * panel.width + j * width) * 4, y * width * 4, (y + 1) * width * 4)
      }
    }
    const rgb = PNG.sync.write(panel, { colorType: 2, filterType: 0, deflateStrategy: 0, deflateLevel: 8 })
    // RGB24 sources must survive the round trip, even when several panes match.
    assert.deepEqual(PNG.sync.read(rgb).data, panel.data, name + ' changed when packed')
    writeFileSync(join(dir, name), rgb)
  }
  console.log(path, frames.length * labels.length, 'source images checked')
}
