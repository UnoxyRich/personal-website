import { basin } from './basin.ts'

// Generate and transfer the large vertex buffer once, off the main thread.
const mesh = basin()
self.postMessage(mesh, { transfer: [mesh.vertices.buffer] })
