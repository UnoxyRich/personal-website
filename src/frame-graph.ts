type Point = { frame: number; before: number; after: number }

// Follow the existing video scrubber without starting a second animation loop.
export async function traceFrames(count: number) {
  const file = await fetch('./data/motion.json')
  if (!file.ok) return
  const { rows }: { rows: Point[] } = await file.json()
  if (rows.length !== count || rows.some((r, i) => r.frame !== i)) return
  const root = document.querySelector<HTMLElement>('#travel .trace')!
  const svg = root.querySelector('svg')!
  const before = root.querySelector('dd.before')!
  const after = root.querySelector('dd.after')!
  const high = Math.ceil(Math.max(...rows.map((r) => Math.max(r.before, r.after))))
  const low = Math.floor(Math.min(...rows.map((r) => Math.min(r.before, r.after))))
  const x = (i: number) => 6 + (468 * i) / (count - 1)
  const y = (v: number) => 125 - (115 * (v - low)) / (high - low)
  function add<K extends keyof SVGElementTagNameMap>(element: K, attributes: Record<string, string | number>) {
    const item = document.createElementNS('http://www.w3.org/2000/svg', element)
    for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, String(value))
    svg.append(item)
    return item
  }
  const marker = add('line', { x1: 0, x2: 0, y1: 4, y2: 130, class: 'marker' })
  for (const bound of [low, high]) {
    add('line', { x1: 0, x2: 480, y1: y(bound), y2: y(bound), class: 'bound' })
  }
  const dots = (['before', 'after'] as const).map((series) => {
    add('polyline', { points: rows.map((p, i) => x(i) + ',' + y(p[series])).join(' '), class: series })
    return add('circle', { r: 5, class: series })
  })
  const label = root.querySelector('p')!
  label.textContent = 'Mean RGB error by frame (' + low + ' to ' + high + ')'
  root.hidden = false
  let shown = -1
  return (frame: number) => {
    if (shown === frame) return
    shown = frame
    const sample = rows[frame - 1]
    if (!sample) return
    const left = String(x(frame - 1))
    marker.setAttribute('x1', left)
    marker.setAttribute('x2', left)
    for (const [i, reading] of [sample.before, sample.after].entries()) {
      dots[i].setAttribute('cx', left)
      dots[i].setAttribute('cy', String(y(reading)))
      ;(i ? after : before).textContent = reading.toFixed(2)
    }
  }
}
