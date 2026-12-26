// Targets 60 frames a second when the device allows. A measurement at the start picks the
// quality level and the picture size. After that, late frames make the picture smaller, and
// then the level lower. When all is calm the size carefully grows again, never above what
// the measurement allowed. Text is not affected.
//
// Some browsers hand out only 30 frames a second, for example to save power. If a smaller
// picture brings no more frames and drawing takes little of the time, the picture is not
// the reason. Then the full size comes back and the slower beat becomes the normal one.
export const BUDGET = 11.5
const FLOOR = 0.55
const SIXTY = 1000 / 60

export type Change = 'none' | 'size' | 'level'

export class Pace {
  scale = 1
  private top = 1
  private gaps: number[] = []
  // Loading makes the first moments rough, so they do not count.
  private rest = 1.5
  private calm = 0
  private patience = 6
  private raised = false
  private beat = SIXTY
  // Size and frame time before the picture was made smaller, to see if that helped.
  private before: { scale: number; gap: number } | null = null

  // How much smaller the picture must be for a frame to fit the budget.
  static fit(milliseconds: number) {
    return Math.min(1, Math.sqrt(BUDGET / milliseconds))
  }
  start(fit: number) {
    this.scale = this.top = Math.max(FLOOR, fit)
  }
  // Cost measures how long the current picture takes to draw. It is only asked when needed.
  tick(milliseconds: number, seconds: number, levels: number, cost: () => number): Change {
    if (milliseconds > 400) return 'none'
    this.rest -= seconds
    if (this.rest > 0) return 'none'
    this.gaps.push(milliseconds)
    if (this.gaps.length < 40) return 'none'
    const gap = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]
    if (gap < this.beat * 0.75) this.beat = SIXTY
    const late = this.gaps.filter((g) => g > this.beat * 1.44).length / this.gaps.length
    const time = this.gaps.reduce((a, b) => a + b) / 1000
    this.gaps = []
    if (late <= 0.1) {
      this.before = null
      this.calm += time
      if (this.scale === this.top || this.calm < this.patience) return 'none'
      this.scale = Math.min(this.top, this.scale * 1.12)
      this.raised = true
      this.calm = 0
      this.rest = 0.6
      return 'size'
    }
    this.calm = 0
    if (this.before && gap > this.before.gap * 0.9 && cost() < gap / 2) {
      this.beat = gap
      this.scale = this.before.scale
      this.before = null
      this.rest = 0.6
      return 'size'
    }
    this.before ??= { scale: this.scale, gap }
    // The last raise was too much for this card, so wait longer before the next.
    if (this.raised) this.patience *= 3
    this.raised = false
    if (this.scale <= FLOOR) {
      if (!levels) return 'none'
      this.scale = Math.min(this.top, 0.75)
      this.rest = 1
      return 'level'
    }
    this.scale = Math.max(FLOOR, this.scale * (late > 0.4 ? 0.76 : 0.88))
    this.rest = 0.6
    return 'size'
  }
}
