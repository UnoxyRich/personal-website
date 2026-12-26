// Unpack the light lantern from the page's own file, so the benchmark includes it.
//   node tools/bench/lantern.mjs public/scene/lantern.bin .work/bench
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'

const [file, out] = process.argv.slice(2)
await MeshoptDecoder.ready
mkdirSync(out, { recursive: true })
const data = new Uint8Array(gunzipSync(readFileSync(file)))
const length = new DataView(data.buffer, data.byteOffset).getUint32(0, true)
const header = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + length)))
const body = data.subarray(4 + length + (-(length + 4) & 7))
const points = [], faces = []
let base = 0
for (const { low, step, light } of header.parts) {
  const v = new Uint8Array(light.vertices.count * light.vertices.stride), t = new Uint8Array(light.index.count * 4)
  MeshoptDecoder.decodeVertexBuffer(v, light.vertices.count, light.vertices.stride, body.subarray(light.vertices.at, light.vertices.at + light.vertices.bytes))
  MeshoptDecoder.decodeIndexBuffer(t, light.index.count, 4, body.subarray(light.index.at, light.index.at + light.index.bytes))
  const q = new Uint16Array(v.buffer)
  for (let i = 0; i < light.vertices.count; i++) for (let k = 0; k < 3; k++) points.push(low[k] + step[k] * q[i * (light.vertices.stride / 2) + k])
  for (const i of new Uint32Array(t.buffer)) faces.push(base + i)
  base += light.vertices.count
}
writeFileSync(`${out}/lantern.f32`, new Uint8Array(new Float32Array(points).buffer))
writeFileSync(`${out}/lantern.u32`, new Uint8Array(new Uint32Array(faces).buffer))
console.log('lantern', faces.length / 3, 'triangles')
