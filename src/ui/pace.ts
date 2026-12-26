// Keeps every device at a steady 60 frames a second. A measurement at the start picks the
// quality level and the picture size. After that, late frames make the picture smaller, and
// then the level lower. When all is calm the size carefully grows again, never above what
// the measurement allowed. Text is not affected.
export const BUDGET = 11.5
const FLOOR = 0.55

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

  // How much smaller the picture must be for a frame to fit the budget.
  static fit(milliseconds: number) {
    return Math.min(1, Math.sqrt(BUDGET / milliseconds))
  }
  start(fit: number) {
    this.scale = this.top = Math.max(FLOOR, fit)
  }
  tick(milliseconds: number, seconds: number, levels: number): Change {
    if (milliseconds > 400) return 'none'
    this.rest -= seconds
    if (this.rest > 0) return 'none'
    this.gaps.push(milliseconds)
    if (this.gaps.length < 40) return 'none'
    const late = this.gaps.filter((g) => g > 24).length / this.gaps.length
    const time = this.gaps.reduce((a, b) => a + b) / 1000
    this.gaps = []
    if (late <= 0.1) {
      this.calm += time
      if (this.scale === this.top || this.calm < this.patience) return 'none'
      this.scale = Math.min(this.top, this.scale * 1.12)
      this.raised = true
      this.calm = 0
      this.rest = 0.6
      return 'size'
    }
    this.calm = 0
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
