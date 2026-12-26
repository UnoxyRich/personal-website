// Keeps the page smooth on any graphics card. When frames arrive late for a while, the
// picture is drawn with fewer pixels. When all is calm it carefully tries more again.
// Text is not affected.
export class Pace {
  scale = 1
  private gaps: number[] = []
  // Loading makes the first seconds rough, so they do not count.
  private rest = 2.5
  private calm = 0
  private patience = 6

  // Returns true when the size should change.
  tick(milliseconds: number, seconds: number) {
    if (milliseconds > 250) return false
    this.rest -= seconds
    if (this.rest > 0) return false
    this.gaps.push(milliseconds)
    if (this.gaps.length < 48) return false
    const middle = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]
    this.gaps = []
    if (middle < 19.5) {
      this.calm += (middle * 48) / 1000
      if (this.scale === 1 || this.calm < this.patience) return false
      this.scale = Math.min(1, this.scale * 1.15)
      this.patience *= 3
    } else {
      if (this.scale <= 0.45) return false
      // Aim a little below the time one frame has at 60 a second.
      this.scale = Math.max(0.45, this.scale * Math.max(0.72, Math.sqrt(15.5 / middle)))
    }
    this.calm = 0
    this.rest = 1
    return true
  }
}
