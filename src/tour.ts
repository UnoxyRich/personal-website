// Order follows the light through the garden. The file IDs are the original
// Blender cameras and are also the shortcuts in the collection.
export const route = ['03', '07', '05', '06', '01', '04', '02', '08', '09']
export const lastStop = route.length - 1
// The return button has a last turn, with no extra scroll distance.
export const loopEnd = route.length
export const chapterAt = (p: number) => Math.round(p) % loopEnd
export const openingOffset = (p: number) => (p > lastStop ? p - loopEnd : p)
export const sceneNames = [
  'A paper lamp',
  'Lanterns in the maple',
  'A second flame',
  'The lit lattice',
  'The upper hall',
  'Lanterns on the water',
  'Twin crests',
  'The blue ravine',
  'Moon on moss',
]
export const nameOf = (id: string) => sceneNames[Number(id) - 1]

type SceneNote = { topic: string; detail: string }
export const notes: Record<string, SceneNote> = {
  '07': {
    topic: 'AI mesh fitting',
    detail:
      'Our AI helped select a chain link from 64 shapes. At the same triangle count, the new chain cut errors in the lantern’s outline by 25% across 72 test views.',
  },
  '05': {
    topic: 'GPU timing',
    detail:
      'We cut the bronze lantern from 40,928 triangles to 9,864. In a 1080p Metal pass drawing 64 lanterns on an M4 Max, median GPU time fell from 0.320 to 0.106 ms.',
  },
  '06': {
    topic: 'Baked lighting',
    detail:
      'In Blender, we bake the light from the paper lamps onto the pavilion. A phone can read that light from a texture as the camera moves, saving a lighting calculation on each tile.',
  },
  '01': {
    topic: 'Geometry compression',
    detail:
      'We store each vertex position relative to the object around it. Switching from 32 to 16 bits per coordinate halves the raw position data that has to travel with the room.',
  },
  '04': {
    topic: 'Visibility culling',
    detail:
      'We remove geometry the camera can never see. We keep the branches behind the screens because a step sideways reveals them through the lattice.',
  },
  '02': {
    topic: 'GPU instancing',
    detail:
      'One maple leaf keeps its serrated edge. The other 2,531 share 44 meshes. Low power cuts leaf triangles by 74% and keeps the veins and wind animation.',
  },
  '08': {
    topic: 'Pixel budget',
    detail:
      'Low power caps the main render at 921,600 pixels. That’s 56% fewer than 1080p. We keep the text sharp and spend less GPU time shading the canopy behind it.',
  },
  '09': {
    topic: 'Game engine checks',
    detail:
      'The optimized lantern kept 99.58% mean silhouette overlap in Blender, Unreal Engine and Unity. We fit the mesh during development, so the AI adds no work to a player’s GPU.',
  },
}
