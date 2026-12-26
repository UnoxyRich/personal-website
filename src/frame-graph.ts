type Point = {
  frame: number
  before: number
  after: number
  changeBefore: number | null
  changeAfter: number | null
}
type Pair = { from: number; to: number; original: number; revised: number }
type Series = { gap: number; pairs: Pair[] }

// A pair belongs to its ending frame. Keep the same frame and vertical scale
// when comparing different spacings. The film still works without either report.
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
  const adjacent: Series = {
    gap: 1,
    pairs: rows
      .slice(1)
      .map((r) => ({ from: r.frame, to: r.frame + 1, original: r.changeBefore!, revised: r.changeAfter! })),
  }
  const reports = [adjacent]
  const root = document.querySelector<HTMLElement>('#travel .trace')!
  const svg = root.querySelector('svg')!
  const text = root.querySelector('p')!
  const before = root.querySelector('dd.before')!
  const after = root.querySelector('dd.after')!
  const step = root.querySelector<HTMLInputElement>('[value="step"]')!
  const spacing = root.querySelector<HTMLElement>('.spacing')!
  const select = spacing.querySelector('select')!
  const info = document.querySelector<HTMLElement>('#travel .delta-info')!
  const change = info.querySelector('output')!
  const worst = info.querySelector('button')!
  const high = Math.ceil(Math.max(...rows.map((r) => Math.max(r.before, r.after))))
  const low = Math.floor(Math.min(...rows.map((r) => Math.min(r.before, r.after))))
  const x = (i: number) => 6 + (468 * i) / (count - 1)
  const y = (v: number) => 125 - (115 * (v - low)) / (high - low || 1)
  const difference = (p: Pair) => Math.round((p.revised - p.original) * 10000) / 10000
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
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
  const marker = add('line', { x1: 0, x2: 0, y1: 4, y2: 130, class: 'marker' })
  let shown = 0,
    series = adjacent,
    peak = adjacent.pairs[0]
  function draw(frame: number) {
    if (shown === frame) return
    const sample = rows[frame - 1]
    if (!sample) return
    shown = frame
    const left = String(x(frame - 1))
    marker.setAttribute('x1', left)
    marker.setAttribute('x2', left)
    if (step.checked) {
      const pair = series.pairs[frame - series.gap - 1]
      before.textContent = pair?.original.toFixed(4) ?? '—'
      after.textContent = pair?.revised.toFixed(4) ?? '—'
      const delta = pair ? difference(pair) : 0
      change.toggleAttribute('data-rise', delta > 0)
      change.textContent = pair
        ? 'Frames ' + pair.from + ' → ' + pair.to + '   ' + (delta > 0 ? '+' : '') + delta.toFixed(4)
        : series.gap === 1
          ? 'No previous frame'
          : 'No pair at this spacing'
    } else {
      before.textContent = sample.before.toFixed(2)
      after.textContent = sample.after.toFixed(2)
      for (const [i, reading] of [sample.before, sample.after].entries()) {
        dots[i].setAttribute('cx', left)
        dots[i].setAttribute('cy', String(y(reading)))
      }
    }
  }
  function plot() {
    const all = reports.flatMap((report) => report.pairs.map(difference))
    const smaller = Math.min(0, ...all),
      larger = Math.max(0, ...all)
    const level = (v: number) => 125 - (115 * (v - smaller)) / (larger - smaller || 1)
    bars.replaceChildren()
    let rises = 0
    peak = series.pairs[0]
    for (const pair of series.pairs) {
      const delta = difference(pair)
      if (delta > 0) rises++
      if (delta > difference(peak)) peak = pair
      add(
        'rect',
        {
          x: x(pair.to - 1) - width / 2,
          y: Math.min(level(0), level(delta)),
          width,
          height: Math.abs(level(0) - level(delta)),
          class: delta > 0 ? 'rise' : 'drop',
        },
        bars,
      )
    }
    add('line', { x1: 0, x2: 480, y1: level(0), y2: level(0), class: 'origin' }, bars)
    worst.hidden = rises === 0
    text.textContent =
      'Error increased in ' +
      rises +
      ' of ' +
      series.pairs.length +
      ' pairs. Bars above zero show a worse match to Blender.'
    svg.setAttribute('aria-label', text.textContent)
  }
  function mode(animate = true) {
    const transitions = step.checked
    lines.style.display = transitions ? 'none' : ''
    bars.style.display = transitions ? '' : 'none'
    info.hidden = !transitions
    spacing.hidden = !transitions || reports.length < 2
    if (transitions) plot()
    else {
      text.textContent = 'Mean absolute RGB error by frame (' + low + ' to ' + high + ')'
      svg.setAttribute('aria-label', 'Original and revised RGB errors across ' + count + ' frames.')
    }
    if (animate && !calm.matches)
      svg.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
    const frame = shown
    shown = 0
    draw(frame)
  }
  // The keyboard-accessible range seeks to the same positions as the plot.
  svg.addEventListener('click', (e) => {
    const bounds = svg.getBoundingClientRect()
    const px = ((e.clientX - bounds.left) * 480) / bounds.width
    jump(
      Math.max(
        step.checked ? series.gap + 1 : 1,
        Math.min(count, Math.round((px - x(0)) / (x(1) - x(0))) + 1),
      ),
    )
  })
  worst.addEventListener('click', () => jump(peak.to))
  root.querySelector('.metric')!.addEventListener('change', () => mode())
  select.addEventListener('change', () => {
    series = reports[select.selectedIndex]
    mode()
  })
  mode(false)
  root.hidden = false
  // Additional spacings are optional. Their absence must not disable the
  // adjacent-frame plot or delay the first seek from a deep link.
  fetch('./data/spacing.json')
    .then(async (r) => {
      if (!r.ok) return
      const { reports: measured }: { reports: Series[] } = await r.json()
      if (
        measured.length !== 3 ||
        measured.some(
          (s, i) =>
            s.gap !== i + 1 ||
            s.pairs.length !== count - s.gap ||
            s.pairs.some(
              (p, k) =>
                p.from !== k + 1 ||
                p.to !== p.from + s.gap ||
                !Number.isFinite(p.original) ||
                !Number.isFinite(p.revised),
            ),
        )
      )
        return
      reports.push(...measured.slice(1))
      if (step.checked) mode(false)
    })
    .catch(() => {})
  return {
    draw,
    highlight() {
      step.checked = true
      select.value = '1'
      series = adjacent
      mode()
      jump(peak.to)
    },
  }
}
