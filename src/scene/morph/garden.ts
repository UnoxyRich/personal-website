import { Matrix4, PerspectiveCamera } from 'three'
import { openingFrame } from '../../timeline.ts'
import { wideView } from '../garden-rail.ts'
import type { Lantern, Library } from '../geometry.ts'
import { Rail } from '../opening.ts'
import type { Garden, Pose } from './pair.ts'

export function openingGarden(lib: Pick<Library, 'space' | 'grove' | 'lantern'>): Garden {
  // Same corners as the polished table in Mirror. Keeping the plane in
  // the mesh lets it form the handrail as the reflected lettering leaves.
  const table = {
    name: 'water',
    position: new Float32Array([
      -1.6615, -0.453, 2.6995, 0.0655, -0.453, 2.6995, -1.6615, -0.453, 4.7105, 0.0655, -0.453, 4.7105,
    ]),
    index: new Uint16Array([0, 2, 1, 2, 3, 1]),
  }
  return {
    id: '03',
    solids: [...lib.space.shapes, ...lib.lantern.parts.map((part) => ({ ...part, name: 'lantern' })), table],
    leaves: lib.grove.plants,
  }
}

export function pose(camera: PerspectiveCamera, range: number): Pose {
  return {
    clip: new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements,
    range,
  }
}

// Match in the authored pose. This separates correspondence from the
// pointer and wind, and makes the trip back reproducible after eviction.
export function neutralCamera(
  view: Lantern['view'],
  aspect: number,
  scene?: { id: string; frame: number[] },
) {
  const camera = new PerspectiveCamera(33, 1, 0.02, 80)
  if (scene) {
    const range = wideView(camera, scene.id, scene.frame, { aspect, x: 0, y: 0, time: 0 })
    return pose(camera, range)
  }
  const rail = new Rail(view)
  rail.resize(aspect, aspect < 1.1)
  rail.place(camera, openingFrame(), 0, 0, 0)
  return pose(camera, 5)
}
