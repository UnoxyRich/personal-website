// The camera follows the page like a weight on a spring. A touchpad already moves in a
// smooth stream, so the spring is stiff and the picture stays under the fingers. A notched
// mouse wheel jumps, stops and jumps again. There the jumps are rounded off first and the
// spring is loose, so the camera starts from zero speed and the notches become one glide.
// The page itself always scrolls natively.
const STIFF = 36,
  LOOSE = 9,
  ROUND = 0.09

export class Follow {
  at = 0
  private goal = 0
  private speed = 0
  private last = 0
  private moved = 0
  private before = 0
  private soft = 0

  jump(to: number) {
    this.at = this.goal = this.last = to
    this.speed = this.moved = this.before = this.soft = 0
  }
  // Called for wheel events. Only listens, so it can never hold up the page.
  wheel({ deltaY, deltaMode }: { deltaY: number; deltaMode: number }) {
    const size = Math.abs(deltaY)
    // Notched wheels report lines, whole hundreds, or on a Mac multiples of 4.000244.
    const mac = size / 4.000244140625
    if (deltaMode !== 0 || (size >= 100 && size % 20 === 0) || (!Number.isInteger(size) && size >= 4 && Math.abs(mac - Math.round(mac)) < 1e-3)) this.soft = 1
  }
  // Both in pixels. Call once per frame.
  step(target: number, seconds: number) {
    const moved = Math.abs(target - this.last)
    // One frame of movement with rest on both sides is a notch, however small it is.
    const notch = moved === 0 && this.moved > 2.5 && this.before === 0
    // So is a frame that moves far while the one before it hardly did.
    const leap = moved > 20 && this.moved < moved * 0.4
    if (notch || leap) this.soft = 1
    else this.soft *= Math.exp(-seconds / (moved > 0 && this.moved > 0 ? 0.14 : 1.6))
    this.before = this.moved
    this.moved = moved
    this.last = target
    this.goal += (target - this.goal) * (1 - Math.exp(-seconds / (1e-4 + ROUND * this.soft)))
    // A critically damped spring, solved exactly, so it is the same at any frame rate.
    const w = STIFF * Math.pow(LOOSE / STIFF, this.soft)
    const off = this.at - this.goal,
      push = this.speed + w * off,
      fade = Math.exp(-w * seconds)
    this.at = this.goal + (off + push * seconds) * fade
    this.speed = (this.speed - w * push * seconds) * fade
    if (Math.abs(this.at - target) < 0.05 && Math.abs(this.speed) < 1) {
      this.at = this.goal = target
      this.speed = 0
    }
    return this.at
  }
  get resting() {
    return this.at === this.last && this.speed === 0
  }
}
