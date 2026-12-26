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
      'We tested the bronze lantern from 72 angles. At the same triangle count, the chain shape our AI selected reduced the number of misplaced silhouette pixels by 25%.',
  },
  '05': {
    topic: 'Geometry budget',
    detail:
      'The roof crest fills the screen as the camera passes. We keep its carved edges in 3D and bake fine detail into the distant tiles. That leaves more GPU time for nearby objects.',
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
      'One leaf keeps its serrated edge in close-up. The other 2,531 share 44 meshes. Low power cuts the leaf triangle count by 74% while keeping the veins and wind animation.',
  },
  '08': {
    topic: 'Pixel budget',
    detail:
      'Low power caps the main render at 921,600 pixels. That’s 56% fewer than 1080p. We keep the text sharp and spend less GPU time shading the canopy behind it.',
  },
  '09': {
    topic: 'Game engine checks',
    detail:
      'We imported both lantern meshes into Blender, Unreal Engine and Unity. The optimized lamp kept 99.58% mean silhouette overlap in each test. The AI runs during development, leaving the player’s GPU free to render the game.',
  },
}
