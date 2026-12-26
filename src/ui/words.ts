import { chapters } from '../story.ts'

// Each chapter's words are on screen for part of its scroll.
const windows: Record<string, [number, number]> = {
  top: [-1, 0.2],
  waste: [0.98, 1.7],
  hidden: [2.02, 2.8],
  shape: [3.16, 3.9],
  tests: [4.14, 4.86],
  light: [5.12, 5.84],
  pixels: [6.12, 6.9],
  proof: [7.06, 7.92],
  research: [8.18, 8.98],
  play: [9.3, 11],
}

export class Words {
  private blocks = chapters.map(({ id }) => {
    const section = document.getElementById(id)!
    const [from, to] = windows[id]
    return { section, from, to, on: false, flows: false }
  })
  constructor() {
    // Headings arrive word by word. Each word rises out of its own line.
    for (const heading of document.querySelectorAll('.words h2')) {
      const words = heading.textContent!.trim().split(/\s+/)
      heading.replaceChildren(
        ...words.flatMap((word, i) => {
          const outer = document.createElement('span')
          const inner = document.createElement('span')
          outer.className = 'word'
          inner.textContent = word
          inner.style.setProperty('--i', String(i))
          outer.append(inner)
          return [outer, document.createTextNode(' ')]
        }),
      )
    }
  }
  // Text that scrolls with the page stays on for its whole pass.
  measure() {
    for (const block of this.blocks) {
      const words = block.section.querySelector('.words')!
      block.flows = getComputedStyle(words).position === 'relative'
    }
  }
  update(t: number) {
    for (const block of this.blocks) {
      const on = block.flows ? t >= Math.floor(block.from) - 0.4 && t < Math.ceil(block.to) + 0.3 : t >= block.from && t < block.to
      if (on === block.on) continue
      block.on = on
      block.section.classList.toggle('on', on)
    }
  }
}
