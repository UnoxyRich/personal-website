import { boundary } from './boundary.ts'

// All interactive annotations come from the same files linked below the tests.
// If a report is unavailable the text, downloads and comparison video still work.
type Pose = { xCm: number; yCm: number; zCm: number; before: number; after: number }
type Timing = {
  medianBefore: number
  medianAfter: number
  batchesPerVersion: number
  reductionPercent: number
  runs: { before: number[]; after: number[] }[]
}
type Experiment = { error: { rows: Pose[] }; timing: Timing }

async function read<T>(file: string): Promise<T> {
  const res = await fetch('./data/' + file + '.json')
  if (!res.ok) throw new Error(file)
  return res.json()
}
function positions(rows: Pose[]) {
  const figure = document.querySelector<HTMLElement>('.errors')!
  const chart = figure.querySelector('.bars')!
  const key = figure.querySelectorAll('.key span')
  const detail = document.createElement('p')
  detail.className = 'offset'
  detail.setAttribute('aria-live', 'polite')
  figure.append(detail)
  const max = Math.ceil(Math.max(...rows.flatMap((r) => [r.before, r.after])))
  const distance = (value: number, positive: string, negative: string) =>
    Math.abs(value) + ' cm ' + (value < 0 ? negative : positive)
  const describe = (r: Pose) =>
    [
      distance(r.xCm, 'right', 'left'),
      distance(r.yCm, 'up', 'down'),
      distance(r.zCm, 'back', 'forward'),
    ].join(', ')
  const select = (row: Pose) => {
    key[0].textContent = 'Original ' + row.before.toFixed(2)
    key[1].textContent = 'Revised ' + row.after.toFixed(2)
    detail.textContent = describe(row)
  }
  for (const [index, row] of rows.entries()) {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.name = 'pose'
    input.type = 'radio'
    input.value = String(index)
    input.checked = index === 0
    input.setAttribute('aria-label', 'View ' + (index + 1) + ', ' + describe(row))
    input.addEventListener('change', () => select(row))
    label.append(input)
    for (const value of [row.before, row.after]) {
      const bar = document.createElement('i')
      bar.style.height = (100 * value) / max + '%'
      label.append(bar)
    }
    const number = document.createElement('span')
    number.textContent = String(index + 1)
    label.append(number)
    chart.append(label)
  }
  select(rows[0])
  figure.hidden = false
}
function timings(quiet: Timing, busy: Timing) {
  const field = document.querySelector<HTMLFieldSetElement>('.workload')!
  const bars = field.querySelector<HTMLElement>('.timing')!
  const headline = document.querySelector<HTMLElement>('.draw-result')!
  const summary = document.querySelector<HTMLElement>('.draw-summary')!
  const percent = document.createElement('span')
  const direction = document.createTextNode('')
  headline.replaceChildren(percent, direction)
  headline.setAttribute('aria-live', 'polite')
  const max = Math.ceil(Math.max(quiet.medianBefore, quiet.medianAfter, busy.medianBefore, busy.medianAfter))
  const pairs = ['Original', 'Revised'].map((label) => {
    const track = document.createElement('div')
    track.className = 'row'
    const name = document.createElement('span')
    name.textContent = label
    const value = document.createElement('b')
    track.append(name, value, document.createElement('i'))
    bars.append(track)
    return { track, value }
  })
  const note = document.createElement('p')
  bars.append(note)
  const update = () => {
    const alone = field.querySelector<HTMLInputElement>('input:checked')!.value === 'quiet'
    const sample = alone ? quiet : busy
    const faster = sample.medianAfter < sample.medianBefore
    const [a, b] = [sample.medianBefore, sample.medianAfter].map((v) => v.toFixed(2))
    // The reported percentage uses the original batch medians before rounding.
    percent.textContent = Math.abs(sample.reductionPercent).toFixed(1) + '%'
    direction.textContent = faster ? ' less time per draw' : ' more time per draw'
    summary.textContent =
      (alone
        ? 'The revision was faster in all six runs with no other benchmark active. '
        : 'The revision was slower in one run with competing GPU work. ') +
      'Median wall time per WebGL draw ' +
      (faster ? 'fell' : 'rose') +
      ' from ' +
      a +
      ' to ' +
      b +
      ' ms.'
    for (const [i, v] of [sample.medianBefore, sample.medianAfter].entries()) {
      pairs[i].track.style.setProperty('--share', String(v / max))
      pairs[i].value.textContent = v.toFixed(2) + ' ms'
    }
    note.textContent =
      sample.batchesPerVersion +
      ' batches per version. ' +
      sample.runs.length +
      (sample.runs.length === 1 ? ' run' : ' runs') +
      ' at 1068 × 720.'
  }
  field.addEventListener('change', update)
  update()
  field.hidden = false
}
read<Experiment>('validation')
  .then(async (primary) => {
    positions(primary.error.rows)
    const second = await read<Experiment>('validation-busy')
    timings(primary.timing, second.timing)
  })
  .catch(() => {
    /* Summary and source files are always in the document. */
  })
export {}

read<Parameters<typeof boundary>[0]>('boundary')
  .then(boundary)
  .catch(() => {
    // The means and conditional effects remain readable without the interactive graph.
  })
