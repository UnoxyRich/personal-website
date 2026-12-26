import { MeshoptDecoder } from 'meshoptimizer/decoder'

// Every scene file is one gzip stream: a length-prefixed JSON header followed by
// blocks encoded with meshoptimizer. tools/scene/compress.mjs writes the layout.
export type Block = { at: number; bytes: number; count: number; stride: number; size: number }
export type Box = { low: number[]; step: number[] }
type Solid = Box & { name: 'room' | 'wood' | 'hall' | 'outer'; vertices: Block; normals: Block | null; seen: Block; rest: Block }
type Leaf = Box & {
  name: 'maple' | 'camellia'
  reach: number
  count: number
  seen: number
  proto: number[][]
  levels: number[][][]
  place: Block
  frame: Block
}
type Species = Box & { kind: string; from: number; count: number; vertices: Block; index: Block }
export type SetHeader = {
  solids: Solid[]
  leaves: Leaf[]
  twigs: Box & { thick: number; count: number; seen: number; data: Block }
  ridge: Box & {
    reach: number
    count: number
    place: Block
    species: Species[]
    slope: Box & { vertices: Block; index: Block }
  }
}
export type LanternPart = Box & {
  name: string
  kind: 'bronze' | 'paper' | 'gold'
  full: { vertices: Block; index: Block }
  light: { vertices: Block; index: Block }
}
export type Trials = Box & { each: number; vertices: Block; index: Block; plain: number; loss: number[] }
export type LanternHeader = {
  before: number
  after: number
  parts: LanternPart[]
  far: Box & { vertices: Block; index: Block }
  trials: Trials
}
export type Word = {
  width: number
  height: number
  baseline: number
  letters: { char: string; position: number[]; normal: number[]; index: number[] }[]
}

export class SceneFile<Header> {
  readonly header: Header
  private body: Uint8Array
  constructor(buffer: ArrayBuffer) {
    const length = new DataView(buffer).getUint32(0, true)
    this.header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
    this.body = new Uint8Array(buffer, 4 + length + (-(length + 4) & 7))
  }
  vertices({ at, bytes, count, stride }: Block) {
    const target = new Uint8Array(count * stride)
    MeshoptDecoder.decodeVertexBuffer(target, count, stride, this.body.subarray(at, at + bytes))
    return target.buffer
  }
  triangles({ at, bytes, count }: Block) {
    const target = new Uint8Array(count * 4)
    if (count) MeshoptDecoder.decodeIndexBuffer(target, count, 4, this.body.subarray(at, at + bytes))
    return new Uint32Array(target.buffer)
  }
}

const url = (name: string) => import.meta.env.BASE_URL + 'scene/' + name

async function request(name: string) {
  const response = await fetch(url(name))
  if (!response.ok || !response.body) throw new Error('Could not load ' + name)
  return response
}

export async function openFile<Header>(name: string) {
  const [response] = await Promise.all([request(name), MeshoptDecoder.ready])
  const stream = response.body!.pipeThrough(new DecompressionStream('gzip'))
  return new SceneFile<Header>(await new Response(stream).arrayBuffer())
}

export const openJson = async <T>(name: string) => (await (await request(name)).json()) as T

// Screens that cannot show the full pictures get half size ones.
const small = Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio) < 2000 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4

export type Picture = ImageBitmap | HTMLImageElement
export async function openPicture(name: string): Promise<Picture> {
  const blob = await (await request((small && !name.endsWith('.webp') ? 'small/' : '') + name)).blob()
  try {
    // Decode and flip away from the main thread.
    return await createImageBitmap(blob, {
      imageOrientation: 'flipY',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
  } catch {
    const image = new Image()
    image.src = URL.createObjectURL(blob)
    await image.decode()
    return image
  }
}
