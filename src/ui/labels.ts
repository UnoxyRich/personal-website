import { Vector3, type PerspectiveCamera } from 'three'
import type { Stage } from '../engine/stage.ts'
import { SEAT } from '../engine/eye.ts'
import { regions } from '../engine/lantern.ts'

type Spot = { x: number; y: number }
type Label = {
  from: number
  to: number
  title: string
  detail?: string
  point: (out: Vector3, stage: Stage) => Vector3
  // Where the text sits from its point, as a share of the smaller screen side.
  wide: [number, number]
  tall?: [number, number] | null
  side: 'left' | 'right'
}

const fixed = (x: number, y: number, z: number) => (out: Vector3) => out.set(x, y, z)
const number = (n: number) => n.toLocaleString('en-US')

// Names pinned to real points in the scene, with a line back to what they name.
export class Labels {
  private items: (Label & { node: HTMLElement; line: SVGPathElement; dot: SVGCircleElement; on: boolean; width: number })[]
  private p = new Vector3()
  constructor(host: HTMLElement, svg: SVGSVGElement, stage: Stage) {
    const { counts } = stage.lantern
    const change = (i: number) =>
      counts[i].before === counts[i].after ? `${number(counts[i].before)}, left alone` : `${number(counts[i].before)} to ${number(counts[i].after)}`
    const names = ['Chain', 'Roof and bells', 'Frame', 'Paper', 'Base']
    const places: [number, number][] = [[0.2, -0.1], [0.24, -0.02], [0.27, 0.02], [0.3, 0.1], [0.24, 0.08]]
    const list: Label[] = [
      { from: 1.02, to: 1.74, title: 'The player sits here', point: fixed(SEAT.x, SEAT.y, SEAT.z), wide: [0.03, 0.16], tall: [-0.1, 0.2], side: 'right' },
      { from: 1.06, to: 1.74, title: 'In colour: what they see', point: fixed(-0.9, 1.05, -4.4), wide: [0.16, -0.16], tall: [0.02, -0.2], side: 'right' },
      { from: 1.1, to: 1.74, title: 'In grey: wasted work', point: fixed(-3.4, -0.7, -14.4), wide: [-0.05, 0.2], tall: null, side: 'right' },
      { from: 2.1, to: 2.5, title: 'Hillside, 126 metres away', detail: '1,700 trees, 10.5 million triangles', point: fixed(8, 22, -160), wide: [0.16, -0.1], tall: [-0.3, -0.16], side: 'right' },
      { from: 2.14, to: 2.6, title: 'Temple roofs', detail: '1.1 million', point: fixed(-1.4, 2.2, -19), wide: [0.2, 0.02], tall: null, side: 'right' },
      { from: 2.66, to: 2.9, title: 'What the player needs is all that stays', point: fixed(-1.2, 1.2, -5), wide: [0.14, -0.16], tall: [-0.3, -0.24], side: 'right' },
      ...regions.map((_, i) => ({
        from: 3.24 + i * 0.022,
        to: 3.86,
        title: names[i],
        detail: change(i),
        point: (out: Vector3, s: Stage) => s.lantern.anchor(i, s.lantern.uniforms.uOpen.value, out),
        wide: places[i],
        tall: null,
        side: 'right' as const,
      })),
      { from: 4.24, to: 4.84, title: 'Simple reduction: 449 pixels off', point: (o, s) => s.trials.at(64.5, s.trials.plain, o), wide: [-0.02, -0.05], tall: [-0.3, -0.07], side: 'left' },
      { from: 4.7, to: 4.84, title: 'Best: 283 pixels off', detail: 'Attempt 19 of 64', point: (o, s) => s.trials.at(s.trials.best, s.trials.loss[s.trials.best], o), wide: [0.03, 0.13], tall: [-0.05, 0.14], side: 'right' },
      { from: 5.26, to: 5.84, title: 'Moonlight', point: fixed(-3.0, 2.6, -5.6), wide: [0.1, -0.1], tall: [0.02, -0.1], side: 'right' },
      { from: 5.42, to: 5.84, title: 'Temple windows', point: fixed(1.9, -0.35, -16.9), wide: [0.1, 0.13], tall: null, side: 'right' },
      { from: 8.3, to: 8.96, title: 'Needed right now', point: (o, s) => o.copy(s.watcher).lerp(s.watcherAim, 0.55), wide: [0.02, -0.24], tall: [-0.1, -0.24], side: 'right' },
      { from: 8.26, to: 8.96, title: 'The player', point: (o, s) => o.copy(s.watcher), wide: [0.04, 0.16], tall: [0, 0.2], side: 'right' },
    ]
    const ns = 'http://www.w3.org/2000/svg'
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
      host.append(node)
      const line = document.createElementNS(ns, 'path'),
        dot = document.createElementNS(ns, 'circle')
      line.setAttribute('pathLength', '1')
      dot.setAttribute('r', '2.5')
      svg.append(line, dot)
      return { ...label, node, line, dot, on: false, width: 0 }
    })
    this.measure()
  }
  measure() {
    for (const item of this.items) item.width = item.node.offsetWidth
  }
  update(t: number, stage: Stage, camera: PerspectiveCamera) {
    const { width, height } = stage
    const phone = width / height < 0.9,
      unit = Math.min(width, height)
    for (const item of this.items) {
      const offset = phone ? item.tall : item.wide
      let on = t >= item.from && t < item.to && !!offset
      let from: Spot | null = null
      if (on) {
        const p = item.point(this.p, stage)
        const ahead = p.clone().applyMatrix4(camera.matrixWorldInverse).z < -0.02
        p.project(camera)
        from = { x: (p.x * 0.5 + 0.5) * width, y: (0.5 - p.y * 0.5) * height }
        on = ahead && from.x > -40 && from.x < width + 40 && from.y > 0 && from.y < height
      }
      if (on !== item.on) {
        item.on = on
        for (const node of [item.node, item.line, item.dot]) node.classList.toggle('on', on)
      }
      if (!on || !from || !offset) continue
      const right = item.side === 'right'
      const margin = 18
      let x = from.x + offset[0] * unit
      const y = Math.min(height - 40, Math.max(84, from.y + offset[1] * unit))
      if (right) x = Math.min(x, width - margin - item.width)
      else x = Math.max(x, margin + item.width)
      x = Math.max(margin, x)
      item.node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      const elbow = right ? x - 10 : x + 10
      item.line.setAttribute('d', `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${elbow.toFixed(1)} ${y.toFixed(1)}`)
      item.dot.setAttribute('cx', from.x.toFixed(1))
      item.dot.setAttribute('cy', from.y.toFixed(1))
    }
  }
}
