import { trunks } from './trunks.ts'
import { shoots } from './shoots.ts'
import { canopy } from './foliage.ts'
import { balustrade, railing, screens } from './joinery.ts'
// Build shared surfaces in the two original Blender coordinate systems.
// The renderer can move either camera after the worker finishes.
import { ornaments, pendants } from './lathe.ts'
import { support, withoutTable } from './bench.ts'
import { architecture } from './shell.ts'
import type { Grove } from '../space.ts'
export type Solid = { name: string; position: Float32Array; index: Uint16Array }
export type Garden = { id: string; solids: Solid[]; leaves: Grove[] }
export type Pose = { clip: number[]; range: number }
export type Pair = { a: Garden; b: Garden; start: Pose; end: Pose; arc: number; turn: number; aspect: number }
export type Transport = {
  faces: Float32Array
  branches: Float32Array
  links: Float32Array
  center: number[]
}

const trees = new Set([
  'bark',
  'twig',
  'spray',
  'far',
  'high',
  'filigree',
  'shoots',
  'fork',
  'rain',
  'boughs',
  'glossy',
  'ferns',
  'hamamelis',
  'grasses',
  'groundcover',
  'berries',
  'fern',
])
const lamps: Record<string, string[]> = {
  '03': ['lantern'],
  '07': ['paper'],
  '05': ['crest'],
  '06': ['veranda-lamp'],
  '01': ['andon'],
  '04': ['tea'],
  '02': ['copper'],
  '08': ['gold'],
  '09': ['parasol'],
}
export function pairMeshes(pair: Pair): Transport {
  const { a, b } = pair
  const models = (g: Garden) => (g === a && g.id === '09' ? ['stone'] : lamps[g.id])
  const pieces = (g: Garden) => g.solids.filter((s) => models(g).includes(s.name))
  const fa = pieces(a),
    fb = pieces(b)
  const lights =
    a.id === '03' ? pendants(fa, fb) : b.id === '03' ? pendants(fb, fa, true) : ornaments(fa[0], fb[0])
  const built = (g: Garden) =>
    g.solids.filter(({ name }) => name !== 'steam' && !trees.has(name) && !models(g).includes(name))
  const detail: Float32Array[] = []
  let buildingsA = built(a),
    buildingsB = built(b)
  if (a.id === '03') {
    const veranda = b.solids.find((s) => s.name === 'veranda')!
    const front = railing(veranda, a.solids.find((s) => s.name === 'water')!)
    detail.push(front.facets)
    buildingsB = buildingsB.map((s) => (s.name === 'veranda' ? front.eaves : s))
    const doors = (s: Solid) => {
      if (!['shoji', 'paper', 'fern', 'wood'].includes(s.name)) return s
      const door = screens(s, veranda)
      detail.push(door.facets)
      return door.rear
    }
    buildingsA = buildingsA.filter((s) => s.name !== 'water').map(doors)
    doors(a.solids.find((s) => s.name === 'fern')!)
  }
  if (a.id === '07') {
    const joint = balustrade(
      buildingsA.find((s) => s.name === 'veranda')!,
      buildingsB.find((s) => s.name === 'rail')!,
    )
    detail.push(joint.facets)
    buildingsA = buildingsA.map((s) => (s.name === 'veranda' ? joint.a : s))
    buildingsB = buildingsB.map((s) => (s.name === 'rail' ? joint.b : s))
  }
  const { joints, roots } = trunks(pair, detail)
  if (a.id === '04' || b.id === '04') {
    if (a.id === '04') buildingsA = buildingsA.map(withoutTable)
    else buildingsB = buildingsB.map(withoutTable)
    detail.push(...support(lights, roots, a.id === '04'))
  }
  const shell = architecture(pair, buildingsA, buildingsB)
  const { branches, patches } = canopy(pair)
  const links = shoots(pair, branches, joints, patches, detail)
  // The lamp is part of this same surface, so its centre can illuminate
  // the surroundings during the turn without projecting a render.
  const center = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i < lights.length; i += 20)
    for (let j = 0; j < 3; j++) {
      center[j] += lights[i + j]
      center[j + 3] += lights[i + j + 10]
    }
  for (let j = 0; j < 6; j++) center[j] *= 20 / lights.length
  const buffers = [shell, lights, ...detail]
  const combined = new Float32Array(buffers.reduce((n, v) => n + v.length, 0))
  let offset = 0
  for (const buffer of buffers) {
    combined.set(buffer, offset)
    offset += buffer.length
  }
  return { faces: combined, branches, links, center }
}
