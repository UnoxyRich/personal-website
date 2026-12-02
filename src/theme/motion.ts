export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v))

export const fmt = (n: number, digits = 3): string => n.toFixed(digits)

/** Fast exponential editorial snap with long silky settle (zero dead tails). */
export const easeOutExpo = (v: number): number => {
  const t = clamp(v)
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)
}

/** Smooth cubic S-curve for reversible mechanical transitions. */
export const easeInOut = (v: number): number => {
  const t = clamp(v)
  return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
}

/** Analytical damped harmonic spring with zero discrete frame-stepping drift. */
export const springOut = (t: number, stiffness = 210, damping = 17): number => {
  if (t <= 0) return 0
  if (t > 2.2) return 1
  const omega = Math.sqrt(stiffness)
  const zeta = damping / (2 * omega)
  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t))
  }
  return 1 - Math.exp(-omega * t) * (1 + omega * t)
}

/**
 * 360-degree conic reveal mask sweeping 0deg -> (360deg + featherDeg) so the
 * trailing feathered edge continuously reaches alpha = 1 before removing the mask.
 */
export const conicRevealMask = (progress: number, featherDeg = 46): string | undefined => {
  const p = clamp(progress)
  if (p >= 0.999) return undefined
  const head = p * (360 + featherDeg)
  const solidEnd = Math.max(0, head - featherDeg)
  return `conic-gradient(from -90deg, #000 0deg, #000 ${fmt(solidEnd, 2)}deg, transparent ${fmt(head, 2)}deg, transparent 360deg)`
}

const SCRAMBLE_GLYPHS = '0123456789ABCDEF/·-'

/**
 * Deterministic left-to-right telemetry lock using hex/dot glyphs while
 * preserving spaces, punctuation, and degree symbols.
 */
export const scrambleText = (target: string, progress: number, seedOffset = 17): string => {
  const p = clamp(progress)
  if (p >= 0.998) return target
  const len = target.length
  const locked = Math.floor(p * len)
  let out = ''
  for (let i = 0; i < len; i++) {
    const ch = target[i]
    if (ch === ' ' || ch === '°' || ch === '.' || ch === '/' || ch === '·' || ch === '-') {
      out += ch
      continue
    }
    if (i < locked) {
      out += ch
    } else {
      const h = Math.imul((i + 1) * 2654435761 + Math.floor(p * 36) * 374761393 + seedOffset, 2246822519) >>> 0
      out += SCRAMBLE_GLYPHS[h % SCRAMBLE_GLYPHS.length]
    }
  }
  return out
}
