type VectorBlock = {
  offset: number
  length: number
  low: number[]
  step: number[]
}
type PartHeader = {
  group: string
  name: string
  material: string
  position: VectorBlock
  offset: number
  count: number
  target?: VectorBlock
  parameters?: VectorBlock
}
type Header = {
  format: number
  parts: PartHeader[]
  tables: Record<string, VectorBlock>
  maps: Record<string, { offset: number; width: number; height: number }>
}
export type SurfaceField = { data: Uint8Array; width: number; height: number }
export type Piece = {
  name: string
  material: string
  position: Float32Array
  index: Uint16Array
  target?: Float32Array
  parameters?: Float32Array
}
export type Library = {
  parts: Record<string, Piece[]>
  tables: Record<string, Float32Array>
  maps: Record<string, SurfaceField>
}

export function unpack(buffer: ArrayBuffer): Library {
  const bytes = new DataView(buffer).getUint32(0, true)
  const header: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, bytes)))
  if (header.format !== 2) throw new Error('Unsupported Koyo geometry')
  const start = 4 + Math.ceil(bytes / 4) * 4
  function vector({ length, offset, low, step }: VectorBlock): Float32Array {
    const q = new Uint16Array(buffer, start + offset, length)
    const data = new Float32Array(length)
    for (let i = 0; i < length; i++) {
      const k = i % low.length
      data[i] = low[k] + q[i] * step[k]
    }
    return data
  }
  const parts: Library['parts'] = {}
  const tables: Library['tables'] = {}
  for (const p of header.parts) {
    const list = (parts[p.group] ??= [])
    list.push({
      name: p.name,
      material: p.material,
      position: vector(p.position),
      index: new Uint16Array(buffer, start + p.offset, p.count),
      target: p.target && vector(p.target),
      parameters: p.parameters && vector(p.parameters),
    })
  }
  for (const [key, item] of Object.entries(header.tables)) tables[key] = vector(item)
  const maps: Library['maps'] = {}
  for (const [key, { offset, width, height }] of Object.entries(header.maps)) {
    maps[key] = { width, height, data: new Uint8Array(buffer, start + offset, width * height * 4) }
  }
  return { parts, tables, maps }
}

export const chapters = ['threshold', 'moonrise', 'maple', 'nightfall'] as const

export async function loadGeometry(progress: () => void): Promise<Library> {
  const library: Library = { parts: {}, tables: {}, maps: {} }
  await Promise.all(
    chapters.map(async (name) => {
      const response = await fetch(import.meta.env.BASE_URL + 'koyo/' + name + '.kyo')
      if (!response.ok || !response.body) throw new Error('Missing geometry for ' + name)
      const bytes = response.body.pipeThrough(new DecompressionStream('gzip'))
      const asset = unpack(await new Response(bytes).arrayBuffer())
      Object.assign(library.parts, asset.parts)
      Object.assign(library.tables, asset.tables)
      Object.assign(library.maps, asset.maps)
      progress()
    }),
  )
  return library
}
