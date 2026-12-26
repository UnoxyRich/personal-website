import { clamp, ramp } from '../engine/math.ts'

// A line between two pictures: the original render on its left, the live one on its
// right. Drag it anywhere on the stage, or move it with the arrow keys.
export class Compare {
  // Where the reader wants the line, and where it is on its way there.
  value = 0.5
  shown = 0.5
  // How freely the live side may look around. Falls to zero while the line is held.
  loose = 1
  private box = document.getElementById('compare')!
  private line = this.box.querySelector<HTMLElement>('.line')!
  private was = this.box.querySelector<HTMLElement>('.was')!
  private now = this.box.querySelector<HTMLElement>('.now')!
  private pace = document.getElementById('pace')!
  private active = false
  private pointer = -1
  private intervals: number[] = []

  count(triangles: number) {
    document.getElementById('ours')!.textContent = triangles.toLocaleString('en-US') + ' triangles'
  }
  constructor(stage: HTMLElement) {
    const start = (event: PointerEvent) => {
      if (!this.active || event.button) return
      this.pointer = event.pointerId
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
      this.set(event.clientX / innerWidth)
    }
    stage.addEventListener('pointerdown', start)
    this.line.addEventListener('pointerdown', start)
    addEventListener('pointermove', (event) => {
      if (event.pointerId === this.pointer) this.set(event.clientX / innerWidth)
    })
    for (const type of ['pointerup', 'pointercancel'] as const)
      addEventListener(type, (event) => {
        if (event.pointerId === this.pointer) this.pointer = -1
      })
    this.set(this.value)
    this.line.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 0.1 : 0.02
      const to = { ArrowLeft: this.value - step, ArrowDown: this.value - step, ArrowRight: this.value + step, ArrowUp: this.value + step, Home: 0, End: 1 }[event.key]
      if (to === undefined) return
      event.preventDefault()
      this.set(to)
    })
  }
  private set(value: number) {
    this.value = clamp(value, 0.02, 0.98)
    const left = Math.round(this.value * 100)
    this.line.setAttribute('aria-valuenow', String(left))
    this.line.setAttribute('aria-valuetext', `${left}% Blender, ${100 - left}% live`)
  }
  // How fast this very screen is showing our version.
  tick(milliseconds: number) {
    if (!this.active || milliseconds > 200) return
    this.intervals.push(milliseconds)
    if (this.intervals.length < 45) return
    const middle = this.intervals.sort((a, b) => a - b)[this.intervals.length >> 1]
    this.intervals = []
    this.pace.textContent = `${Math.round(1000 / middle)} fps here`
  }
  update(split: number, seconds: number) {
    this.shown += (this.value - this.shown) * (1 - Math.exp(-seconds * (this.pointer < 0 ? 12 : 40)))
    this.loose += ((this.pointer < 0 ? 1 : 0) - this.loose) * (1 - Math.exp(-seconds * (this.pointer < 0 ? 1.6 : 14)))
    const on = split > 0.004
    if (on !== this.active) {
      this.active = on
      this.box.hidden = !on
      this.intervals.length = 0
      this.pace.textContent = ''
    }
    if (!on) return
    this.box.style.opacity = String(ramp(0, 0.85, split / this.shown))
    const x = split * innerWidth
    this.line.style.transform = `translateX(${x.toFixed(1)}px)`
    // Each caption fades before it would leave the screen.
    const place = (node: HTMLElement, left: number, room: number) => {
      node.style.transform = `translateX(${left.toFixed(1)}px)`
      node.style.opacity = String(clamp((room - node.offsetWidth - 14) / 18))
    }
    const gap = innerWidth < 600 ? 11 : 18
    place(this.was, x - gap - this.was.offsetWidth, x)
    place(this.now, x + gap, innerWidth - x)
  }
}
