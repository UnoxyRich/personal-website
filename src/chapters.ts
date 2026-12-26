import { clamp, mix } from './timeline.ts'

import { lastStop, loopEnd } from './tour.ts'

export const bound = (p: number) => Math.max(0, Math.min(lastStop, p))

// Retain integer coordinates for every stop, even when a phone rounds
// the native scroll offset to an adjacent device pixel.
export function destination(p: number, direction: number) {
  return bound(direction > 0 ? Math.floor(p + 0.006) + 1 : Math.ceil(p - 0.006) - 1)
}

// Ease the first and last fifth of the move, leaving the camera
// almost constant in speed. The camera rail eases each change in direction.
export function glide(t: number) {
  const ease = 0.21
  const distance = (v: number) => {
    if (v >= ease) return v - 0.5 * ease
    const q = v / ease
    return ease * q * q * q * (1 - q * 0.5)
  }
  return t <= 0.5 ? distance(t) / (1 - ease) : 1 - distance(1 - t) / (1 - ease)
}

export class WheelGesture {
  private last = -Infinity
  private travel = 0
  private fired = false
  private previous = 0

  push(delta: number, now: number) {
    if (!delta) return 0
    const gap = now - this.last
    const reverse = delta * this.travel < 0
    // A trackpad can keep reporting momentum for hundreds of milliseconds.
    // Require a fresh impulse, a direction change or a pause before rearming.
    const fresh = gap > 150 || (gap > 78 && Math.abs(delta) > Math.max(11, this.previous * 1.8))
    if (fresh || reverse) {
      this.travel = 0
      this.fired = false
    }
    this.last = now
    this.previous = Math.abs(delta)
    this.travel += delta
    if (this.fired || Math.abs(this.travel) < 16) return 0
    this.fired = true
    return Math.sign(this.travel)
  }
}

export class Journey {
  private queuedReturn = false
  private move?: { from: number; to: number; elapsed: number; duration: number }
  private grip?: { id: number; start: number; y: number; distance: number; to: number }
  position = 0
  get active() {
    return !!this.move || !!this.grip
  }
  get held() {
    return !!this.grip
  }
  get destination() {
    return this.move?.to ?? this.position
  }

  sync(p: number) {
    this.queuedReturn = false
    this.move = this.grip = undefined
    this.position = bound(p)
  }

  replay(reduced: boolean) {
    if (reduced) return this.sync(0)
    if (this.move?.to === loopEnd) return
    // A click can arrive just before the last turn settles.
    if (this.position < lastStop) {
      this.go(lastStop, false)
      if (this.move) {
        this.queuedReturn = true
        return
      }
    }
    this.glideTo(loopEnd)
  }

  go(p: number, reduced: boolean) {
    this.queuedReturn = false
    this.grip = undefined
    p = bound(p)
    if (this.move?.to === p && !reduced) return
    const d = Math.abs(p - this.position)
    if (reduced || d < 0.0005 || d > 1.005) return this.sync(p)
    this.glideTo(p)
  }
  private glideTo(p: number) {
    const d = Math.abs(p - this.position)
    const duration = 0.14 + 1.54 * Math.pow(d, 0.81)
    this.move = { from: this.position, to: p, elapsed: 0, duration }
  }

  step(direction: number, reduced: boolean) {
    if (this.held) return
    if (this.move && (this.move.to - this.position) * direction > 0) return
    if (this.move?.to === loopEnd || this.position > lastStop) {
      if (direction < 0) this.go(lastStop, reduced)
      else this.replay(reduced)
      return
    }
    this.go(destination(this.position, direction), reduced)
  }

  press(id: number, y: number) {
    if (this.position > lastStop || this.move?.to === loopEnd) return
    this.grip = { id, start: this.position, y, distance: 0, to: this.destination }
  }

  drag(id: number, y: number, height: number, ready?: (from: number, to: number) => boolean) {
    const grip = this.grip
    if (!grip || id !== grip.id) return
    const distance = grip.y - y
    if (!grip.distance && Math.abs(distance) < 5) return
    this.move = undefined
    grip.distance = distance
    grip.to = destination(grip.start, distance)
    // Remember the intent while the next model is still preparing. Releasing
    // the gesture will play the move from the last position actually seen.
    if (ready && !ready(grip.start, grip.to)) return
    this.position = mix(
      grip.start,
      grip.to,
      clamp(Math.abs(distance) / Math.max(200, Math.min(360, height * 0.42))),
    )
  }

  release(id: number, reduced: boolean, cancelled = false) {
    const grip = this.grip
    if (!grip || id !== grip.id) return
    this.grip = undefined
    if (grip.distance !== 0)
      this.go(!cancelled && Math.abs(grip.distance) > 26 ? grip.to : grip.start, reduced)
  }

  tick(dt: number, reduced: boolean) {
    if (!this.move || this.held) return
    const move = this.move
    move.elapsed += dt
    if (reduced || move.elapsed >= move.duration) {
      const restart = this.queuedReturn
      this.sync(move.to === loopEnd ? 0 : move.to)
      if (restart) this.replay(reduced)
      return
    }
    this.position = mix(move.from, move.to, glide(move.elapsed / move.duration))
  }
}
