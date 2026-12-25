import { unpackSpace } from './space.ts'

// Positions use metres in a right-handed frame centred on the hanging lantern.
export type Part = {
  name: string
  kind: 'bronze' | 'paper' | 'gold'
  position: Float32Array
  index: Uint16Array
}
export type View = { focal: number; shift: number; aspect: number; camera: [number, number, number] }
export type Lantern = { view: View; parts: Part[] }
type Header = Pick<Part, 'kind' | 'name'> & {
  low: number[]
  step: number[]
  vertices: number
  offset: number
  length: number
  start: number
}

export function unpack(buffer: ArrayBuffer): Lantern {
  const bytes = new DataView(buffer).getUint32(0, true)
  const header: { version: number; view: View; parts: Header[] } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, bytes)),
  )
  if (header.version !== 3) throw Error('Unsupported Koyo geometry')
  const base = 4 + Math.ceil(bytes / 4) * 4
  const parts = header.parts.map(({ name, kind, low, step, vertices, offset, length, start }) => {
    const values = new Uint16Array(buffer, base + offset, vertices * 3)
    const position = Float32Array.from(values, (x, i) => low[i % 3] + step[i % 3] * x)
    return { name, kind, position, index: new Uint16Array(buffer, base + start, length) }
  })
  return { view: header.view, parts }
}

export async function read(name: string, signal?: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'koyo/' + name + '.kyo', { signal })
  if (!response.ok || !response.body) throw new Error('Missing Koyo data ' + name)
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

let reference: Promise<Lantern> | undefined
export function loadControl() {
  return read('control').then(unpack)
}
export function loadSource() {
  return (reference ??= read('source')
    .then(unpack)
    .catch((e) => {
      reference = undefined
      throw e
    }))
}
export type LightSource = HTMLImageElement | ImageBitmap
export function releaseLight(image: LightSource | null) {
  if (image && 'close' in image) image.close()
}
export async function texture(name: string): Promise<LightSource> {
  const url = import.meta.env.BASE_URL + 'koyo/' + name + '.webp'
  if (typeof createImageBitmap === 'function') {
    const result = await fetch(url)
    if (!result.ok) throw Error('Missing Kōyō light map ' + name)
    const blob = await result.blob()
    try {
      // Decode and orient off the hot path. Doing the vertical flip on
      // first use forces a full image conversion inside texSubImage2D.
      return await createImageBitmap(blob, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      })
    } catch {
      // Older WebKit builds may implement only a subset of the options.
    }
  }
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}
export async function loadGeometry(progress: () => void) {
  const device = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }
  const compact =
    device.connection?.saveData === true ||
    matchMedia('(prefers-reduced-data: reduce)').matches ||
    matchMedia('(pointer: coarse)').matches ||
    navigator.hardwareConcurrency <= 4 ||
    (device.deviceMemory ?? 8) <= 4
  const lightMap = (name: string) => texture((compact ? 'compact/' : '') + name)
  const resolved = <T>(data: T) => {
    progress()
    return data
  }
  const [lantern, ranges, radiance, opening, space, grove, canopy, horizon, washi, hall] = await Promise.all([
    read('lantern').then(unpack).then(resolved),
    read('courtyard')
      .then((buffer) => new Uint16Array(buffer))
      .then(resolved),
    lightMap('radiance').then(resolved),
    lightMap('03-blue-hour').then(resolved),
    read('space').then(unpackSpace).then(resolved),
    read('grove').then(unpackSpace).then(resolved),
    lightMap('canopy').then(resolved),
    lightMap('horizon').then(resolved),
    lightMap('washi').then(resolved),
    lightMap('hall').then(resolved),
    document.fonts.load('500 260px Cormorant', 'KŌYŌ'),
  ])
  return { lantern, ranges, radiance, opening, space, grove, canopy, horizon, washi, hall, compact }
}
export type Library = Awaited<ReturnType<typeof loadGeometry>>
