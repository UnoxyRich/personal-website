// Order follows the light through the garden. The file IDs are the original
// Blender cameras and are also the shortcuts in the collection.
export const route = ['03', '07', '05', '06', '01', '04', '02', '08', '09']
export const lastStop = route.length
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
    topic: 'Silhouette fitting',
    detail:
      'A lamp has to read from across the garden. At the same triangle count, our AI-fitted chain cut silhouette errors by 25% across 72 views of the bronze lantern.',
  },
  '05': {
    topic: 'Level of detail',
    detail:
      'A few steps change the outline of the railing. The distant ridge barely moves. We keep the rail in 3D and bake fine tile detail into the roof, freeing GPU time for moving characters.',
  },
  '06': {
    topic: 'Lighting',
    detail:
      'We bake the glow from the paper lamps into the pavilion in Blender. A phone can sample that light as the camera moves, without tracing a new set of rays for every tile.',
  },
  '01': {
    topic: 'Geometry compression',
    detail:
      'We store positions as 16-bit values inside each object’s bounds. That halves the position data before transfer compression and helps the room load as the player approaches.',
  },
  '04': {
    topic: 'Visibility',
    detail:
      'We cut geometry outside the camera’s travel and bake the garden with the screens hidden. When players move sideways, the lattice reveals the branches behind it.',
  },
  '02': {
    topic: 'Foliage',
    detail:
      'Here, 2,532 leaves share 44 meshes. Each keeps its own angle, light and motion. Switch on low power to cut the leaf triangles by another 75% while keeping the veins visible.',
  },
  '08': {
    topic: 'Pixel budget',
    detail:
      'Low power caps the main render at 921,600 pixels. That’s 56% fewer than 1080p. We keep the text sharp and spend less GPU time shading the canopy behind it.',
  },
  '09': {
    topic: 'The player’s view',
    detail:
      'Our AI compares candidate meshes during development. Only the selected geometry ships. Players on integrated graphics can spend their frame budget on lighting and motion instead of running an AI model.',
  },
}
