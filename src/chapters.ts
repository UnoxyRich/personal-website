import { clamp, stops, mix } from './timeline.ts'

export const positions = [0, ...stops]

// The path is continuous. Stops only determine where a gesture will land.
export function neighbor(p: number, direction: number) {
  const gap = 0.002
  if (direction > 0) return positions.find((n) => n > p + gap) ?? 1
  for (let i = positions.length - 1; i >= 0; i--) {
    if (positions[i] < p - gap) return positions[i]
  }
  return 0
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
    this.move = this.grip = undefined
    this.position = clamp(p)
  }

  go(p: number, reduced: boolean) {
    this.grip = undefined
    const d = Math.abs(p - this.position)
    if (reduced || d < 0.0005) return this.sync(p)
    const duration = Math.min(2.22, 0.32 + 1.96 * Math.sqrt(d))
    this.move = { from: this.position, to: p, elapsed: 0, duration }
  }

  step(direction: number, reduced: boolean) {
    if (this.held) return
    let start = this.position
    if (this.move) {
      const { from, to, elapsed } = this.move
      if ((to - from) * direction > 0) {
        if (elapsed < 0.32) return
        start = to
      } else if (Math.abs(this.position - from) < 0.002) {
        this.go(from, reduced)
        return
      }
    }
    this.go(neighbor(start, direction), reduced)
  }

  press(id: number, y: number) {
    this.grip = { id, start: this.position, y, distance: 0, to: this.destination }
  }

  drag(id: number, y: number, height: number) {
    const grip = this.grip
    if (!grip || id !== grip.id) return
    const distance = grip.y - y
    if (!grip.distance && Math.abs(distance) < 5) return
    this.move = undefined
    grip.distance = distance
    grip.to = neighbor(grip.start, Math.sign(distance))
    this.position = mix(
      grip.start,
      grip.to,
      clamp(Math.abs(distance) / Math.max(190, Math.min(420, height * 0.49))),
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
    if (reduced || move.elapsed >= move.duration) return this.sync(move.to)
    this.position = mix(move.from, move.to, glide(move.elapsed / move.duration))
  }
}
