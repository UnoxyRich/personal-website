import { onMounted, ref } from 'vue'

let cachedTileUrl: string | null = null

function hash32(x: number): number {
  let h = x | 0
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Pre-bakes a deterministic 160x160 offscreen archival print grain tile once
 * per session using 32-bit imul avalanche hashing (zero live feTurbulence shimmer).
 */
export function buildGrainTile(): string {
  if (cachedTileUrl) return cachedTileUrl
  if (typeof document === 'undefined') return ''

  const size = 160
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const img = ctx.createImageData(size, size)
  const data = img.data
  const maxAlpha = 19

  for (let i = 0; i < size * size; i++) {
    const h = hash32(i + 0x9e3779b9)
    const u = h / 0xffffffff
    const offset = i * 4
    if (u > 0.45) {
      const norm = (u - 0.45) / 0.55
      data[offset] = 24
      data[offset + 1] = 22
      data[offset + 2] = 18
      data[offset + 3] = Math.round(norm * norm * maxAlpha)
    } else {
      data[offset + 3] = 0
    }
  }

  ctx.putImageData(img, 0, 0)
  cachedTileUrl = canvas.toDataURL('image/png')
  return cachedTileUrl
}

export function useGrainTile() {
  const tileUrl = ref<string>(cachedTileUrl ?? '')
  onMounted(() => {
    tileUrl.value = buildGrainTile()
  })
  return tileUrl
}
