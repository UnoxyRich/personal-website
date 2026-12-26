import { chapters } from '../story.ts'

// Each chapter's words are on screen for part of its scroll.
const windows: Record<string, [number, number]> = {
  top: [-1, 0.2],
  waste: [0.98, 1.7],
  hidden: [2.02, 2.8],
  shape: [3.16, 3.9],
  tests: [4.14, 4.86],
  light: [5.12, 5.84],
  pixels: [6.12, 6.92],
  proof: [7.04, 7.92],
  labs: [8.18, 8.98],
  play: [9.3, 11],
}

export class Words {
  private blocks = chapters.map(({ id }) => {
    const section = document.getElementById(id)!
    const [from, to] = windows[id]
    return { section, from, to, on: false }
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
  update(t: number) {
    for (const block of this.blocks) {
      const on = t >= block.from && t < block.to
      if (on === block.on) continue
      block.on = on
      block.section.classList.toggle('on', on)
    }
  }
}
