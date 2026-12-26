import { Vector3, type PerspectiveCamera } from 'three'
import type { Stage } from '../engine/stage.ts'
import { SEAT } from '../engine/eye.ts'
import { regions } from '../engine/lantern.ts'
import { clamp } from '../engine/math.ts'

type Spot = { x: number; y: number }
type Label = {
  from: number
  to: number
  title: string
  detail?: string
  point?: (out: Vector3, stage: Stage) => Vector3
  // Or a point on the screen itself.
  spot?: (stage: Stage) => Spot
  when?: (stage: Stage) => boolean
  // Where the text sits from its point, as a share of the smaller screen side.
  wide: [number, number]
  tall?: [number, number] | null
  side: 'left' | 'right'
}

const fixed = (x: number, y: number, z: number) => (out: Vector3) => out.set(x, y, z)
const right = new Vector3()
const number = (n: number) => n.toLocaleString('en-US')

// Names pinned to real points in the scene, with a line back to what they name.
export class Labels {
  private items: (Label & { node: HTMLElement; line: HTMLElement; dot: HTMLElement; on: boolean; width: number })[]
  private p = new Vector3()
  private level: HTMLElement
  // Where the words of each chapter begin on a phone. Labels stay above them.
  private floors: number[] = []
  constructor(host: HTMLElement, stage: Stage) {
    const { counts } = stage.lantern
    const change = (i: number) =>
      counts[i].before === counts[i].after ? `${number(counts[i].before)}, left alone` : `${number(counts[i].before)} to ${number(counts[i].after)}`
    const names = ['Chain', 'Roof and bells', 'Frame', 'Paper', 'Base']
    const places: [number, number][] = [[0.2, -0.1], [0.24, -0.02], [0.27, 0.02], [0.3, 0.1], [0.24, 0.08]]
    const list: Label[] = [
      { from: 1.02, to: 1.74, title: 'The player sits here', point: fixed(SEAT.x, SEAT.y, SEAT.z), wide: [0.03, 0.16], tall: [-0.1, 0.2], side: 'right' },
      { from: 1.06, to: 1.74, title: 'In colour: what they see', point: fixed(-0.9, 1.05, -4.4), wide: [0.16, -0.16], tall: [0.02, -0.2], side: 'right' },
      { from: 1.1, to: 1.74, title: 'In grey: wasted work', point: fixed(-3.4, -0.7, -14.4), wide: [-0.05, 0.2], tall: null, side: 'right' },
      { from: 2.1, to: 2.5, title: 'Hillside, 131 metres away', detail: '1,700 trees, 10.5 million triangles', point: fixed(24, 13, -136), wide: [0.12, -0.1], tall: [-0.42, 0.14], side: 'right' },
      { from: 2.14, to: 2.6, title: 'Temple roofs', detail: '1.1 million', point: fixed(-1.4, 2.2, -19), wide: [0.2, 0.02], tall: null, side: 'right' },
      { from: 2.66, to: 2.9, title: 'What the player needs is all that stays', point: fixed(-1.2, 1.2, -5), wide: [0.14, -0.16], tall: [-0.3, -0.24], side: 'right' },
      ...regions.map((_, i) => ({
        from: 3.24 + i * 0.022,
        to: 3.86,
        title: names[i],
        detail: change(i),
        point: (out: Vector3, s: Stage) => s.lantern.anchor(i, s.lantern.uniforms.uOpen.value, right.setFromMatrixColumn(s.eye.matrixWorld, 0), out),
        wide: places[i],
        tall: null,
        side: 'right' as const,
      })),
      { from: 4.2, to: 4.86, title: 'Simple reduction: 449', point: (o, s) => s.trials.at(63, s.trials.plain, o), wide: [-0.03, -0.055], tall: [-0.1, -0.08], side: 'left' },
      { from: 4.36, to: 4.86, title: 'Best try: 283', point: (o, s) => s.trials.at(s.trials.best, s.trials.loss[s.trials.best] - 14, o), wide: [0.035, 0.085], tall: [-0.02, 0.1], side: 'right' },
      { from: 4.6, to: 4.86, title: 'Later tries stay close to the best', point: (o, s) => s.trials.at(46, 272, o), wide: [0.035, 0.085], tall: null, side: 'right' },
      { from: 5.22, to: 5.66, title: 'Moonlight', detail: '22 lights', point: fixed(-2.15, 1.12, -4.9), wide: [0.12, -0.1], tall: [0.02, -0.1], side: 'right' },
      { from: 5.38, to: 5.66, title: 'Garden lamps', detail: '5 lights', point: fixed(-0.1, 0.62, -5.2), wide: [0.16, -0.14], tall: [0.02, -0.14], side: 'right' },
      { from: 5.53, to: 5.7, title: 'Temple windows', detail: '3 lights', point: fixed(1.55, -0.35, -16.9), wide: [0.1, 0.14], tall: null, side: 'right' },
      { from: 5.76, to: 5.9, title: 'Lantern and room', detail: '18 lights', point: fixed(0.09, 0.02, 0), wide: [0.12, 0.1], tall: [-0.1, 0.2], side: 'right' },
      { from: 6.42, to: 6.8, title: 'Drawn', spot: (s) => s.pixel(8, 8), wide: [0.09, -0.06], tall: [0.05, -0.09], side: 'right' },
      { from: 6.66, to: 6.8, title: 'Filled in by AI', when: (s) => s.learned, spot: (s) => s.pixel(9, -5), wide: [0.09, 0.07], tall: [-0.1, 0.12], side: 'right' },
      { from: 8.3, to: 8.96, title: 'Needed right now', point: (o, s) => o.copy(s.watcher).lerp(s.watcherAim, 0.55), wide: [0.02, -0.24], tall: [-0.1, -0.24], side: 'right' },
      { from: 8.26, to: 8.96, title: 'The player', point: (o, s) => o.copy(s.watcher), wide: [0.04, 0.16], tall: [0, 0.2], side: 'right' },
    ]
    const piece = (name: string) => {
      const node = document.createElement('i')
      node.className = name
      return node
    }
    this.items = list.map((label) => {
      const node = document.createElement('div')
      node.className = 'label ' + label.side
      const title = document.createElement('b')
      title.textContent = label.title
      node.append(title)
      if (label.detail) {
        const detail = document.createElement('span')
        detail.textContent = label.detail
        node.append(detail)
      }
      const line = piece('thread'),
        dot = piece('dot')
      host.append(line, dot, node)
      return { ...label, node, line, dot, on: false, width: 0 }
    })
    this.level = piece('level')
    host.prepend(this.level)
    this.measure()
  }
  measure() {
    for (const item of this.items) item.width = item.node.offsetWidth
    this.floors = [...document.querySelectorAll('.words')].map((w) => w.getBoundingClientRect().top)
  }
  // The score to beat, as a level line that grows with the number of attempts.
  private rule(t: number, stage: Stage, camera: PerspectiveCamera) {
    const on = t > 4.16 && t < 4.88
    this.level.classList.toggle('on', on)
    if (!on) return
    const { trials, width, height } = stage
    const reach = clamp((t - 4.16) / 0.3) * 63
    const at = (i: number) => {
      const p = trials.at(i, trials.plain, this.p).project(camera)
      return [(p.x * 0.5 + 0.5) * width, (0.5 - p.y * 0.5) * height]
    }
    const [x, y] = at(-1),
      [u, v] = at(reach)
    this.level.style.width = `${Math.hypot(u - x, v - y).toFixed(1)}px`
    this.level.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.atan2(v - y, u - x).toFixed(4)}rad)`
  }
  update(t: number, stage: Stage, camera: PerspectiveCamera) {
    this.rule(t, stage, camera)
    const { width, height } = stage
    const phone = width / height < 0.9,
      unit = Math.min(width, height)
    for (const item of this.items) {
      const offset = phone ? item.tall : item.wide
      let on = t >= item.from && t < item.to && !!offset && (item.when?.(stage) ?? true)
      let from: Spot | null = null
      if (on && item.spot) from = item.spot(stage)
      else if (on && item.point) {
        const p = item.point(this.p, stage)
        const ahead = p.clone().applyMatrix4(camera.matrixWorldInverse).z < -0.02
        p.project(camera)
        from = { x: (p.x * 0.5 + 0.5) * width, y: (0.5 - p.y * 0.5) * height }
        on = ahead && (!phone || from.y < this.floors[Math.floor(t)] - 12) && from.x > -40 && from.x < width + 40 && from.y > 0 && from.y < height
      }
      if (on !== item.on) {
        item.on = on
        for (const node of [item.node, item.line, item.dot]) node.classList.toggle('on', on)
      }
      if (!on || !from || !offset) continue
      const right = item.side === 'right'
      const margin = 18
      let x = from.x + offset[0] * unit
      const low = phone ? Math.min(height, this.floors[Math.floor(t)] ?? height) - 34 : height - 40
      const y = Math.min(low, Math.max(84, from.y + offset[1] * unit))
      if (right) x = Math.min(x, width - margin - item.width)
      else x = Math.max(x, margin + item.width)
      x = Math.max(margin, x)
      item.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      const elbow = right ? x - 10 : x + 10
      const dx = elbow - from.x,
        dy = y - from.y
      item.line.style.transform = `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad) scaleX(${(Math.hypot(dx, dy) / 100).toFixed(4)})`
      item.dot.style.transform = `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px)`
    }
  }
}
