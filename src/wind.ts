import { crossfade } from './crossfade.ts'

type Variant = 'windCut' | 'narrow' | 'indexed'
type Layer = 'original' | 'edit' | 'diff'
type Sample = { frame: number; metres: number } & Record<Variant, { changed: number; different: number }>
type Measurement = { rows: Sample[]; pixels: number }
const labels = { windCut: 'Instant switch', narrow: 'Short fade', indexed: 'Reuse vertices' }
const columns = { windCut: 1, narrow: 2, indexed: 3 }
const pane = document.querySelector<HTMLElement>('#inspector')!
const get = <T extends HTMLElement>(selector: string) => pane.querySelector<T>(selector)!
const poster = get<HTMLImageElement>('img')
const frame = get<HTMLCanvasElement>('canvas')
const seek = get<HTMLInputElement>('#camera')
const live = get<HTMLOutputElement>('output')
const download = document.querySelector<HTMLAnchorElement>('#strip')!
const status = get<HTMLElement>('.fallback-note')
const { width, height } = frame
const transition = crossfade(get('.capture'))

async function prepare() {
  const response = await fetch('./data/wind/report.json')
  if (!response.ok) throw Error('Report unavailable')
  const sweep: Measurement = (await response.json()).images.sweep
  if (sweep.pixels !== width * height || sweep.rows.length !== 67) throw Error('Unexpected camera path')
  // Files 000 and 001 are endpoints. Keep equal spacing by sample number, not distance.
  const samples = [...sweep.rows].sort((a, b) => a.metres - b.metres)
  const bars = samples.map(() => get('.bars').appendChild(document.createElement('i')))
  const buffer = document.createElement('canvas')
  buffer.width = width
  buffer.height = height
  const scratch = buffer.getContext('2d', { alpha: false, willReadFrequently: true })!
  const context = frame.getContext('2d', { alpha: false })!
  if (!context || !scratch) throw Error('No canvas')
  const selection = () => get<HTMLInputElement>('[name=edit]:checked').value as Variant
  const layer = () => get<HTMLInputElement>('[name=layer]:checked').value as Layer
  const peak = (edit: Variant) =>
    samples.reduce((top, r, i) => (r[edit].changed > samples[top][edit].changed ? i : top), 0)
  const src = (n: number) => './data/wind/sweep/' + String(n).padStart(3, '0') + '.png'
  const href = (r: Sample) => src(r.frame)
  const cache = new Map<number, HTMLImageElement>()
  const counts = (r: Sample, edit: Variant) => r[edit].changed / sweep.pixels
  let wanted = seek.valueAsNumber
  let busy = false
  let presented = -1
  let shown: Variant | undefined
  let shownLayer: Layer | undefined

  function describe() {
    const edit = selection()
    const sample = samples[wanted]
    const where = sample.metres.toFixed(1) + ' m'
    const ratio = counts(sample, edit)
    seek.setAttribute(
      'aria-valuetext',
      where + ', ' + (ratio * 100).toFixed(2) + ' percent of pixels over the limit',
    )
    bars.forEach((bar, i) => {
      const frac = counts(samples[i], edit)
      bar.style.height = Math.max(4, frac * 1600) + '%'
      bar.classList.toggle('fail', frac > 0.01)
      bar.classList.toggle('active', i === wanted)
    })
    get<HTMLButtonElement>('[data-jump=worst]').disabled = edit === 'indexed'
    get('[data-jump=worst]').textContent = edit === 'indexed' ? 'All pixels match' : 'Largest difference'
  }

  function draw(img: HTMLImageElement, index: number) {
    const sample = samples[index]
    const edit = selection()
    const mode = layer()
    const column = columns[edit]
    if (img.naturalWidth !== width * 4 || img.naturalHeight !== height)
      throw Error('Unexpected capture dimensions')
    if (index === presented && edit === shown && mode === shownLayer) return
    const copy = (n: number) => scratch.drawImage(img, n * width, 0, width, height, 0, 0, width, height)
    copy(mode === 'edit' ? column : 0)
    if (mode === 'diff') {
      const original = scratch.getImageData(0, 0, width, height)
      const a = original.data
      copy(column)
      const b = scratch.getImageData(0, 0, width, height).data
      for (let i = 0; i < a.length; i += 4) {
        const over =
          Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) >= 16
        if (over) {
          a[i] = 102
          a[i + 1] = 238
          a[i + 2] = 255
        } else {
          a[i] *= 0.72
          a[i + 1] *= 0.72
          a[i + 2] *= 0.72
        }
      }
      scratch.putImageData(original, 0, 0)
    }
    // Blend discrete jumps, but keep neighbouring samples crisp while scrubbing.
    if (presented >= 0 && (Math.abs(presented - index) > 1 || shown !== edit || shownLayer !== mode))
      transition.capture(width, height, (ctx) => ctx.drawImage(frame, 0, 0))
    else transition.clear()
    context.drawImage(buffer, 0, 0)
    frame.hidden = false
    poster.hidden = true
    transition.reveal()
    shown = edit
    shownLayer = mode
    presented = index
    const distance = sample.metres.toFixed(1) + ' m'
    const fraction = counts(sample, edit)
    const percentage = (fraction * 100).toFixed(2) + '%'
    get('.distance').textContent = distance
    const verdict = !sample[edit].different ? 'Exact match' : fraction > 0.01 ? 'Fails' : 'Passes'
    live.textContent = percentage + ' · ' + verdict
    live.classList.toggle('failed', fraction > 0.01)
    const info =
      mode === 'diff'
        ? 'Differences highlighted in cyan'
        : mode === 'edit'
          ? 'Edited image'
          : 'Original image'
    frame.setAttribute(
      'aria-label',
      labels[edit] +
        ', ' +
        distance +
        '. ' +
        info +
        '. ' +
        sample[edit].changed.toLocaleString('en-US') +
        ' pixels differ by at least 16 levels.',
    )
    download.href = href(sample)
    status.textContent = ''
    get('figcaption').textContent =
      'Drag across the bars to change views. Orange marks a failure. In Differences, cyan marks pixels that changed by at least 16 levels in any channel.'
  }

  // Only one pending decode. A drag can cross dozens of positions before the
  // first image arrives. Discard stale requests and load the latest one next.
  async function update() {
    wanted = seek.valueAsNumber
    describe()
    if (busy) return
    busy = true
    try {
      while (true) {
        const index = wanted
        const row = samples[index]
        let img = cache.get(index)
        try {
          if (!img) {
            if (row.frame === 36) img = poster
            else {
              img = new Image()
              img.src = href(row)
            }
            await img.decode()
            cache.set(index, img)
            if (cache.size > 4) cache.delete(cache.keys().next().value!)
          }
          if (index === wanted) {
            draw(img, index)
            break
          }
        } catch {
          if (index !== wanted) continue
          if (presented < 0) throw Error('Initial view unavailable')
          status.textContent =
            'This view did not load. The previous image is still visible. Choose another view or try again.'
          seek.valueAsNumber = wanted = presented
          get<HTMLInputElement>('[name=edit][value="' + shown + '"]').checked = true
          get<HTMLInputElement>('[name=layer][value="' + shownLayer + '"]').checked = true
          describe()
          break
        }
      }
    } finally {
      busy = false
    }
  }
  await update()
  pane.querySelectorAll<HTMLElement>('.scrub,fieldset,.distance').forEach((el) => (el.hidden = false))
  seek.addEventListener('input', update)
  pane.querySelectorAll('input[type=radio]').forEach((el) => el.addEventListener('change', update))
  pane.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((button) =>
    button.addEventListener('click', () => {
      seek.valueAsNumber =
        button.dataset.jump === 'near'
          ? 0
          : button.dataset.jump === 'far'
            ? samples.length - 1
            : peak(selection())
      void update()
    }),
  )
}
prepare().catch(() => {
  status.textContent =
    'The interactive comparison is unavailable. All three results and the original data are below.'
})
