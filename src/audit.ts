import { compareView, size } from './measure.ts'
import { loadControl, loadSource, type Lantern } from './scene/geometry.ts'
import type { measure } from './measure.ts'
type Summary = ReturnType<typeof measure>
type Report = { silhouette: Summary; control: { silhouette: Summary } }

// The plot comes from the actual mesh buffers. Keep all 1,024² samples
// when counting, crop only the empty margins of the displayed diagram.
export function setupAudit(dialog: HTMLDialogElement, optimized: Lantern) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  const azimuth = find<HTMLInputElement>('#azimuth')
  const pitches = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-pitch]'))
  const variants = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-variant]'))
  const count = find('#sample-count')
  const figure = find('#overlap')
  const zoom = find('#zoom')
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.width = 480
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const buffer = document.createElement('canvas')
  buffer.width = canvas.width
  buffer.height = canvas.height
  const bufferCtx = buffer.getContext('2d')!
  const image = bufferCtx.createImageData(canvas.width, size)
  const pixels = image.data
  let data: { reference: Lantern; control: Lantern; report: Report } | undefined
  let tuned = true
  let elevation = 0
  let drawId = 0
  let enlarged = false

  function paint() {
    ctx.clearRect(0, 0, canvas.width, size)
    ctx.imageSmoothingEnabled = false
    if (enlarged) ctx.drawImage(buffer, 200, 312, 80, size / 6, 0, 0, canvas.width, size)
    else ctx.drawImage(buffer, 0, 0)
  }

  function toggleZoom() {
    enlarged = !enlarged
    figure.setAttribute('aria-pressed', String(enlarged))
    figure.setAttribute('aria-label', enlarged ? 'Show full lantern' : 'Zoom in on chain')
    zoom.textContent = enlarged ? 'Full lantern' : 'Inspect chain ×6'
    paint()
  }
  zoom.addEventListener('click', toggleZoom)
  figure.addEventListener('click', toggleZoom)

  function draw() {
    drawId = 0
    if (!dialog.open || !data) return
    const { a, b, intersection, union } = compareView(
      data.reference.parts,
      tuned ? optimized.parts : data.control.parts,
      azimuth.valueAsNumber,
      elevation,
    )
    const left = (size - canvas.width) / 2
    pixels.fill(0)
    for (let y = 0; y < size; y++) {
      let k = y * size + left
      let j = 4 * (size - 1 - y) * canvas.width
      for (let x = 0; x < canvas.width; x++, k++, j += 4) {
        if (!a[k] && !b[k]) continue
        const shared = a[k] === b[k]
        pixels[j] = shared ? 154 : 255
        pixels[j + 1] = shared ? 177 : 126
        pixels[j + 2] = shared ? 192 : 43
        pixels[j + 3] = 255
      }
    }
    bufferCtx.putImageData(image, 0, 0)
    paint()
    find('#result').textContent = ((100 * intersection) / union).toFixed(2) + '%'
    count.textContent =
      intersection.toLocaleString('en-US') + ' shared pixels · ' + (union - intersection) + ' differ'
  }

  function update() {
    for (const button of pitches)
      button.setAttribute('aria-pressed', String(Number(button.dataset.pitch) === elevation))
    find('#angle').textContent = azimuth.value + '°'
    for (const button of variants)
      button.setAttribute('aria-pressed', String(tuned === (button.dataset.variant === 'tuned')))
    if (data) {
      const stats = tuned ? data.report.silhouette : data.report.control.silhouette
      find('#mean').textContent = (stats.average * 100).toFixed(2) + '%'
      find('#minimum').textContent = (stats.minimum * 100).toFixed(2) + '%'
    }
    if (!drawId) drawId = requestAnimationFrame(draw)
  }
  azimuth.addEventListener('input', update)
  for (const button of variants)
    button.addEventListener('click', () => {
      tuned = button.dataset.variant === 'tuned'
      update()
    })
  for (const button of pitches)
    button.addEventListener('click', () => {
      elevation = Number(button.dataset.pitch)
      update()
    })
  find('#worst').addEventListener('click', () => {
    if (!data) return
    const stats = tuned ? data.report.silhouette : data.report.control.silhouette
    const worst = stats.measurements.find((m) => m.intersection / m.union === stats.minimum)!
    elevation = worst.elevation
    azimuth.value = String(worst.azimuth)
    update()
  })
  find('#audit-close').addEventListener('click', () => dialog.close())
  for (const button of document.querySelectorAll('.audit-open')) {
    button.addEventListener('click', async () => {
      dialog.showModal()
      if (data) return update()
      count.textContent = 'Calculating from both meshes…'
      try {
        const [reference, control, report] = await Promise.all([
          loadSource(),
          loadControl(),
          fetch(import.meta.env.BASE_URL + 'koyo/measurements.json').then((r) => r.json() as Promise<Report>),
        ])
        data = { reference, control, report }
        figure.replaceChildren(canvas)
        update()
      } catch {
        count.textContent = 'The source mesh is offline. Reopen to retry or download the test data.'
      }
    })
  }
}
