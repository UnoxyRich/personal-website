import { loopEnd } from './tour.ts'

export const bound = (p: number) => Math.max(0, Math.min(loopEnd, p))

// Interpolate between the actual CSS addresses of consecutive chapters.
// Some displays deliver fractional scroll offsets. Mapping just one
// rounded pixel to the stop would move backwards on the next subpixel.
export function positionAt(offset: number, length: number) {
  const stop = Math.round(bound(offset / length))
  const anchor = Math.round(stop * length)
  const delta = offset - anchor
  const adjacent = Math.round((stop + Math.sign(delta)) * length)
  return bound(stop + delta / Math.max(1, Math.abs(adjacent - anchor)))
}

// Only explicit key presses use the one-pixel tolerance. The browser
// can land a fraction of a CSS pixel short of a requested destination.
export function destination(p: number, direction: number, length = Infinity) {
  const nearest = Math.round(p)
  const start = Math.abs(nearest - p) < 1 / length ? nearest : p
  return bound(direction > 0 ? Math.floor(start) + 1 : Math.ceil(start) - 1)
}

export function dragTo(start: number, distance: number, span: number) {
  return bound(start + distance / Math.max(1, span))
}
