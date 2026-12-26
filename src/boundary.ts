type Arm = 'original' | 'fadeOnly' | 'skipGlowOnly' | 'both'
type Position = { signedCm: number; errors: Record<Arm, [number, number]> }
type Scores = Record<Arm, number>
const mean = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length
const offset = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value)

// Each difference changes one setting, keeping the other fixed.
export function effects(scores: Scores) {
  const { original, fadeOnly, skipGlowOnly, both } = scores
  return [original - fadeOnly, skipGlowOnly - both, original - skipGlowOnly, fadeOnly - both]
}
export function boundary({ rows }: { rows: Position[] }) {
  const section = document.querySelector<HTMLElement>('.diagnostic')!
  const graph = section.querySelector('figure')!
  const bars = graph.querySelector<HTMLElement>('.gain-bars')!
  const controls = section.querySelector<HTMLElement>('.matrix-controls')!
  const location = controls.querySelector<HTMLSelectElement>('.location')!
  const seed = controls.querySelector<HTMLSelectElement>('.seed')!
  const tie = section.querySelector<HTMLElement>('.tie')!
  const title = section.querySelector('caption strong')!
  const cells = section.querySelectorAll('td')
  const changes = section.querySelectorAll('.effects b')
  const order: Arm[] = ['original', 'skipGlowOnly', 'fadeOnly', 'both']
  function summarize(points: Position[]): Scores {
    const result = {} as Scores
    for (const arm of order) {
      result[arm] = mean(
        points.map(({ errors }) => (seed.value === 'mean' ? mean(errors[arm]) : errors[arm][+seed.value])),
      )
    }
    return result
  }
  let selected: Position | undefined
  function display(row?: Position) {
    selected = row
    const scores = summarize(row ? [row] : rows)
    const gains = effects(scores)
    title.textContent = row
      ? 'Offset of ' + offset(row.signedCm) + ' cm'
      : 'Mean across ' + rows.length + ' positions'
    cells.forEach((cell, i) => {
      cell.textContent = scores[order[i]].toFixed(4)
      cell.classList.toggle('best', scores[order[i]] === Math.min(...Object.values(scores)))
    })
    changes.forEach((cell, i) => {
      cell.textContent = gains[i].toFixed(4)
    })
    tie.hidden = gains[0] !== 0 || gains[1] !== 0
    changes[0].parentElement!.hidden = !tie.hidden
    location.value = row ? String(row.signedCm) : 'all'
  }
  const positions = rows.map((row, i) => {
    const label = document.createElement('label')
    const radio = document.createElement('input')
    radio.type = 'radio'
    radio.name = 'boundary'
    radio.value = String(row.signedCm)
    location.add(new Option(offset(row.signedCm) + ' cm', radio.value))
    radio.addEventListener('change', () => display(row))
    const pair = [document.createElement('i'), document.createElement('i')]
    const tick = document.createElement('span')
    if (i % 3 === 0) tick.textContent = offset(row.signedCm)
    label.append(radio, ...pair, tick)
    bars.append(label)
    return { radio, pair, row }
  })
  function refresh() {
    const values = positions.map(({ row }) => {
      const gains = effects(summarize([row]))
      return [gains[1], gains[3]]
    })
    const max = Math.ceil(10 * Math.max(...values.flat())) / 10
    positions.forEach(({ radio, pair, row }, i) => {
      const [a, b] = values[i]
      const name =
        offset(row.signedCm) +
        ' cm. ' +
        (a === 0 ? 'Both fades give the same error' : 'Earlier fade reduces error by ' + a.toFixed(4)) +
        '. Skipping glow reduces error by ' +
        b.toFixed(4)
      radio.setAttribute('aria-label', name)
      radio.title = name
      pair.forEach((bar, j) => {
        bar.style.height = (100 * values[i][j]) / max + '%'
      })
    })
    display(selected)
  }
  location.addEventListener('change', () => {
    positions.forEach(({ radio }) => {
      radio.checked = radio.value === location.value
    })
    display(rows.find((row) => String(row.signedCm) === location.value))
  })
  seed.addEventListener('change', refresh)
  refresh()
  controls.hidden = graph.hidden = false
  sampling(rows)
}

// Enumerate subsets of the 13 measured positions. Weight both Blender references
// equally. Integer millionths preserve ties at the published precision.
export function compareSubsets(rows: Position[]) {
  if (!rows.length || rows.length > 16) throw Error('Expected a short measured camera path')
  const delta = rows.map(({ errors }) =>
    errors.fadeOnly.reduce(
      (d, n, i) => d + Math.round(n * 1e6) - Math.round(errors.skipGlowOnly[i] * 1e6),
      0,
    ),
  )
  const direction = Math.sign(delta.reduce((sum, d) => sum + d, 0))
  if (!direction) throw Error('No full-path preference')
  const sizes = Array.from({ length: rows.length + 1 }, () => ({ total: 0, reversed: 0, tied: 0 }))
  const visit = (from: number, count: number, sum: number) => {
    if (count) {
      const bin = sizes[count]
      bin.total++
      if (sum === 0) bin.tied++
      else if (sum * direction < 0) bin.reversed++
    }
    for (let i = from; i < delta.length; i++) visit(i + 1, count + 1, sum + delta[i])
  }
  visit(0, 0, 0)
  return sizes
}

function sampling(rows: Position[]) {
  const block = document.querySelector<HTMLElement>('.budget')!
  const seek = block.querySelector<HTMLInputElement>('input')!
  const size = block.querySelector('#subset-size')!
  const bar = block.querySelector<HTMLElement>('.budget-line span')!
  const caption = block.querySelector('output')!
  const results = compareSubsets(rows)
  seek.max = String(rows.length)
  const redraw = () => {
    const count = seek.valueAsNumber
    const { total, reversed } = results[count]
    const pct = ((100 * reversed) / total).toFixed(1) + '%'
    size.textContent = count + ' of ' + rows.length
    seek.setAttribute('aria-valuetext', size.textContent + ' positions')
    bar.style.width = pct
    caption.textContent =
      total === 1
        ? 'All 13 positions give the full ranking. The earlier fade wins.'
        : reversed.toLocaleString('en-US') +
          ' of ' +
          total.toLocaleString('en-US') +
          ' sets (' +
          pct +
          ') reverse the ranking and favor skipping glow.'
  }
  seek.addEventListener('input', redraw)
  redraw()
  block.hidden = false
}
