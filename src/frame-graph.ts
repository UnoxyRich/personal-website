type Point = {
  frame: number
  before: number
  after: number
  changeBefore: number | null
  changeAfter: number | null
}

// One measured row per movie frame. A transition belongs to its ending frame.
export async function traceFrames(count: number, jump: (frame: number) => void) {
  const file = await fetch('./data/motion.json')
  if (!file.ok) return
  const { rows }: { rows: Point[] } = await file.json()
  if (
    !Array.isArray(rows) ||
    rows.length !== count ||
    count < 2 ||
    rows.some(
      (r, i) =>
        r.frame !== i ||
        !Number.isFinite(r.before) ||
        !Number.isFinite(r.after) ||
        (i > 0 && (!Number.isFinite(r.changeBefore) || !Number.isFinite(r.changeAfter))),
    )
  )
    return
  const root = document.querySelector<HTMLElement>('#travel .trace')!
  const svg = root.querySelector('svg')!
  const text = root.querySelector('p')!
  const before = root.querySelector('dd.before')!
  const after = root.querySelector('dd.after')!
  const step = root.querySelector<HTMLInputElement>('[value="step"]')!
  const info = root.querySelector<HTMLElement>('.delta-info')!
  const change = info.querySelector('output')!
  const worst = info.querySelector('button')!
  const high = Math.ceil(Math.max(...rows.map((r) => Math.max(r.before, r.after))))
  const low = Math.floor(Math.min(...rows.map((r) => Math.min(r.before, r.after))))
  // Published values have four decimals. Subtract in ten-thousandths.
  const deltas = rows.slice(1).map((r) => Math.round((r.changeAfter! - r.changeBefore!) * 10000) / 10000)
  const largest = Math.max(...deltas)
  const smaller = Math.min(0, ...deltas)
  const larger = Math.max(0, largest)
  const x = (i: number) => 6 + (468 * i) / (count - 1)
  const y = (v: number) => 125 - (115 * (v - low)) / (high - low || 1)
  const level = (v: number) => 125 - (115 * (v - smaller)) / (larger - smaller || 1)

  function add<K extends keyof SVGElementTagNameMap>(
    element: K,
    attributes: Record<string, string | number>,
    parent: SVGElement = svg,
  ) {
    const item = document.createElementNS('http://www.w3.org/2000/svg', element)
    for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, String(value))
    parent.append(item)
    return item
  }

  const lines = add('g', {})
  for (const bound of [low, high]) {
    add('line', { x1: 0, x2: 480, y1: y(bound), y2: y(bound), class: 'bound' }, lines)
  }
  const dots = (['before', 'after'] as const).map((series) => {
    add('polyline', { points: rows.map((p, i) => x(i) + ',' + y(p[series])).join(' '), class: series }, lines)
    return add('circle', { r: 5, class: series }, lines)
  })
  const bars = add('g', {})
  const width = (x(1) - x(0)) * 0.72
  for (const [i, delta] of deltas.entries()) {
    add(
      'rect',
      {
        x: x(i + 1) - width / 2,
        y: Math.min(level(0), level(delta)),
        width,
        height: Math.abs(level(0) - level(delta)),
        class: delta > 0 ? 'rise' : 'drop',
      },
      bars,
    )
  }
  add('line', { x1: 0, x2: 480, y1: level(0), y2: level(0), class: 'origin' }, bars)
  const marker = add('line', { x1: 0, x2: 0, y1: 4, y2: 130, class: 'marker' })
  let shown = 0
  function draw(frame: number) {
    if (shown === frame) return
    const sample = rows[frame - 1]
    if (!sample) return
    shown = frame
    const left = String(x(frame - 1))
    marker.setAttribute('x1', left)
    marker.setAttribute('x2', left)
    if (step.checked) {
      before.textContent = sample.changeBefore?.toFixed(4) ?? '—'
      after.textContent = sample.changeAfter?.toFixed(4) ?? '—'
      const delta = deltas[frame - 2]
      change.toggleAttribute('data-rise', delta > 0)
      change.textContent =
        frame === 1
          ? 'No previous frame'
          : `Frames ${frame - 1} → ${frame}   ${delta > 0 ? '+' : ''}${delta.toFixed(4)}`
    } else {
      before.textContent = sample.before.toFixed(2)
      after.textContent = sample.after.toFixed(2)
      for (const [i, reading] of [sample.before, sample.after].entries()) {
        dots[i].setAttribute('cx', left)
        dots[i].setAttribute('cy', String(y(reading)))
      }
    }
  }

  const mode = () => {
    const transitions = step.checked
    lines.style.display = transitions ? 'none' : ''
    bars.style.display = transitions ? '' : 'none'
    info.hidden = !transitions
    text.textContent = transitions
      ? 'Change in error. Bars above zero show a worse match to Blender.'
      : `Mean RGB error by frame (${low} to ${high})`
    svg.setAttribute(
      'aria-label',
      transitions
        ? `Frame-to-frame pixel change error increased in ${deltas.filter((d) => d > 0).length} of ${deltas.length} transitions.`
        : `Original and revised RGB errors across ${count} frames.`,
    )
    const frame = shown
    shown = 0
    draw(frame)
  }
  // The keyboard-accessible range input seeks to the same positions as the plot.
  svg.addEventListener('click', (e) => {
    const bounds = svg.getBoundingClientRect()
    const px = ((e.clientX - bounds.left) * 480) / bounds.width
    jump(Math.max(step.checked ? 2 : 1, Math.min(count, Math.round((px - x(0)) / (x(1) - x(0))) + 1)))
  })
  worst.hidden = largest <= 0
  worst.addEventListener('click', () => jump(deltas.indexOf(largest) + 2))
  root.querySelector('.metric')!.addEventListener('change', mode)
  mode()
  root.hidden = false
  return draw
}
