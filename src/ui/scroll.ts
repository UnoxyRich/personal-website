import { chapters } from '../story.ts'
import { clamp } from '../engine/math.ts'

// Turns the page offset into story time. The page itself always scrolls natively.
export class Scroll {
  private tops: number[] = []
  private sections = chapters.map((c) => document.getElementById(c.id)!)
  private end = 1

  measure() {
    const y = scrollY
    this.tops = this.sections.map((s) => s.getBoundingClientRect().top + y)
    this.end = document.documentElement.scrollHeight - innerHeight
  }
  get y() {
    return clamp(scrollY, 0, this.end)
  }
  get time() {
    return this.at(this.y)
  }
  // Story time at a page offset.
  at(y: number) {
    const { tops } = this
    for (let i = tops.length - 1; i >= 0; i--) {
      if (y < tops[i]) continue
      const next = tops[i + 1] ?? this.end
      return i + clamp((y - tops[i]) / Math.max(1, next - tops[i]))
    }
    return 0
  }
  // The offset where a chapter reads best.
  offset(index: number) {
    const top = this.tops[index]
    const words = this.sections[index].querySelector<HTMLElement>('.words')!
    if (getComputedStyle(words).position === 'relative') {
      // The research section scrolls normally on small screens. Land where its
      // heading can be read, even after text wraps or the phone rotates.
      const first = words.firstElementChild!.getBoundingClientRect().top + scrollY
      return Math.round(Math.max(top, first - Math.max(88, innerHeight * 0.18)))
    }
    const next = this.tops[index + 1] ?? this.end
    return Math.round(top + (next - top) * chapters[index].read)
  }
}
