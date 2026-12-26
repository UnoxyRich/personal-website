import { pairMeshes, type Pair } from './pair.ts'
self.addEventListener('message', (e: MessageEvent<{ order: number; pair: Pair }>) => {
  const { order, pair } = e.data
  try {
    const data = pairMeshes(pair)
    self.postMessage(
      { order, data },
      { transfer: [data.faces.buffer, data.branches.buffer, data.links.buffer] },
    )
  } catch (error) {
    console.error('Could not prepare the Kōyō geometry', error)
    self.postMessage({ order })
  }
})
