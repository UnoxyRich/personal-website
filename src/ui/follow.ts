// The camera follows the page like a weight on a spring. A touchpad already moves in a
// smooth stream, so the spring is stiff and the picture stays under the fingers. A mouse
// wheel jumps in steps, so the spring softens and turns the steps into one glide. The page
// itself always scrolls natively.
const STIFF = 36,
  LOOSE = 10.5

export class Follow {
  at = 0
  private speed = 0
  private last = 0
  private moved = 0
  private soft = 0

  jump(to: number) {
    this.at = this.last = to
    this.speed = this.moved = this.soft = 0
  }
  // Both in pixels. Call once per frame.
  step(target: number, seconds: number) {
    const moved = Math.abs(target - this.last)
    // A step is a frame that moves far while the one before it hardly did.
    if (moved > 20 && this.moved < moved * 0.4) this.soft = 1
    else this.soft *= Math.exp(-seconds / (moved > 0 ? 0.16 : 0.7))
    this.moved = moved
    this.last = target
    // A critically damped spring, solved exactly, so it is the same at any frame rate.
    const w = STIFF * Math.pow(LOOSE / STIFF, this.soft)
    const off = this.at - target,
      push = this.speed + w * off,
      fade = Math.exp(-w * seconds)
    this.at = target + (off + push * seconds) * fade
    this.speed = (this.speed - w * push * seconds) * fade
    if (Math.abs(this.at - target) < 0.05 && Math.abs(this.speed) < 1) {
      this.at = target
      this.speed = 0
    }
    return this.at
  }
  get resting() {
    return this.at === this.last && this.speed === 0
  }
}
