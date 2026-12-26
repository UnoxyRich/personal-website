import { pairMeshes, type Pair } from './pair.ts'
self.addEventListener('message', (e: MessageEvent<{ order: number; pair: Pair }>) => {
  const { order, pair } = e.data
  const data = pairMeshes(pair)
  self.postMessage({ order, data }, { transfer: [data.faces.buffer, data.branches.buffer] })
})
