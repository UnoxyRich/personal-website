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
}
