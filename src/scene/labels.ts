import { Vector3, type PerspectiveCamera } from 'three'
import type { Lantern } from './geometry.ts'

// Extract the outline of each named surface at its label height. As the
// eye orbits, the leader follows an intersection on that exact mesh.
const landmarks = [
  ['Forged chain', 0.243, 1.4],
  ['Weather cap', 0.151, 0.96],
  ['Pleated washi', 0.042, 0.59],
  ['Bronze filament', -0.077, 0.82],
  ['Lower pan', -0.137, 0.81],
] as const

export function anchors(model: Lantern) {
  return landmarks.map(([name, y, bearing]) => {
    const segments: number[][] = []
    for (const part of model.parts.filter((o) => o.name.split('.')[0] === name)) {
      const { position: p, index } = part
      for (let i = 0; i < index.length; i += 3) {
        const edge: number[] = []
        for (let j = 0; j < 3; j++) {
          const a = index[i + j] * 3,
            b = index[i + ((j + 1) % 3)] * 3
          if (p[a + 1] > y === p[b + 1] > y) continue
          const t = (y - p[a + 1]) / (p[b + 1] - p[a + 1])
          edge.push(p[a] + t * (p[b] - p[a]), p[a + 2] + t * (p[b + 2] - p[a + 2]))
        }
        if (edge.length === 4) segments.push(edge)
      }
    }
    if (!segments.length) throw Error('Missing label surface ' + name)
    return (target: Vector3, yaw: number, side: number) => {
      const angle = yaw + side * bearing,
        x = Math.sin(angle),
        z = Math.cos(angle)
      let best = -Infinity,
        nearest = -Infinity,
        px = 0,
        pz = 0
      for (const [ax, az, bx, bz] of segments) {
        const a = ax * z - az * x,
          b = bx * z - bz * x
        const t = a / (a - b)
        if (t >= 0 && t <= 1) best = Math.max(best, x * (ax + t * (bx - ax)) + z * (az + t * (bz - az)))
        // The centre of a link is hollow. Use its nearest visible side
        // when that radial line passes through a gap.
        const score = ax * x + az * z
        if (score > nearest) {
          nearest = score
          px = ax
          pz = az
        }
      }
      return best > 0 ? target.set(best * x, y, best * z) : target.set(px, y, pz)
    }
  })
}

export function markers(host: SVGSVGElement, buttons: HTMLElement[]) {
  const dot = new Vector3()
  const tags = buttons.map((button, index) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const point = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    point.setAttribute('r', '2.6')
    host.append(line, point)
    return { button, line, point, index, x: 0, y: 0, side: 1 }
  })
  let dirty = true
  const observer = new ResizeObserver(() => (dirty = true))
  observer.observe(host)
  buttons.forEach((el) => observer.observe(el))
  return (eye: PerspectiveCamera, selected: number, force: boolean, attach: ReturnType<typeof anchors>) => {
    if (dirty || force) {
      const { top, left, width } = host.getBoundingClientRect()
      for (const tag of tags) {
        const rect = tag.button.getBoundingClientRect()
        tag.side = rect.left - left < width * 0.5 ? -1 : 1
        tag.x = tag.side < 0 ? rect.right - left + 9 : rect.left - left - 13
        tag.y = rect.top - top + rect.height / 2
      }
      dirty = false
    }
    const { clientWidth: w, clientHeight: h } = host
    const yaw = Math.atan2(eye.position.x, eye.position.z)
    for (const { index, line, point, x, y, side } of tags) {
      const active = selected < 0 || selected === index
      line.style.opacity = point.style.opacity = active ? '1' : '0'
      if (!active) continue
      attach[index](dot, yaw, side).project(eye)
      const u = (0.5 + 0.5 * dot.x) * w,
        v = (0.5 - 0.5 * dot.y) * h
      const elbow = x + (u - x) * 0.36
      line.setAttribute('d', `M${x} ${y} H${elbow} L${u} ${v}`)
      point.setAttribute('cx', String(u))
      point.setAttribute('cy', String(v))
    }
  }
}
