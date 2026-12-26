import { loopEnd } from './tour.ts'

export const bound = (p: number) => Math.max(0, Math.min(loopEnd, p))

// An integer chapter can fall between two CSS pixels. Only identify its
// nearest address as the exact stop. Even a one-pixel wheel tick moves.
export function positionAt(offset: number, length: number) {
  const p = bound(offset / length)
  const stop = Math.round(p)
  return offset === Math.round(stop * length) ? stop : p
}

// Only explicit navigation controls request a whole chapter.
export function destination(p: number, direction: number) {
  return bound(direction > 0 ? Math.floor(p) + 1 : Math.ceil(p) - 1)
}

export function dragTo(start: number, distance: number, span: number) {
  return bound(start + distance / Math.max(1, span))
}
