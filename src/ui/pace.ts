// Keeps the page smooth on any graphics card. When frames arrive late too often, the
// picture is drawn with fewer pixels. When all is calm it carefully tries more again.
// Text is not affected.
const FLOOR = 0.5

export class Pace {
  scale = 1
  // What the first measurement allowed. Never go above it.
  private top = 1
  private gaps: number[] = []
  // Loading makes the first moments rough, so they do not count.
  private rest = 1.5
  private calm = 0
  private patience = 6
  private raised = false

  // Start from a measured frame instead of waiting for the first stutter.
  start(milliseconds: number) {
    this.scale = this.top = Math.min(1, Math.max(FLOOR, Math.sqrt(11.5 / milliseconds)))
  }
  // Returns true when the size should change.
  tick(milliseconds: number, seconds: number) {
    if (milliseconds > 400) return false
    this.rest -= seconds
    if (this.rest > 0) return false
    this.gaps.push(milliseconds)
    if (this.gaps.length < 40) return false
    const late = this.gaps.filter((g) => g > 24).length / this.gaps.length
    const time = this.gaps.reduce((a, b) => a + b) / 1000
    this.gaps = []
    if (late <= 0.1) {
      this.calm += time
      if (this.scale === this.top || this.calm < this.patience) return false
      this.scale = Math.min(this.top, this.scale * 1.12)
      this.raised = true
    } else {
      this.calm = 0
      if (this.scale <= FLOOR) return false
      // The last raise was too much for this card, so wait longer before the next.
      if (this.raised) this.patience *= 3
      this.raised = false
      this.scale = Math.max(FLOOR, this.scale * (late > 0.4 ? 0.76 : 0.88))
    }
    this.calm = 0
    this.rest = 0.6
    return true
  }
}
