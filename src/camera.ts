import { crossfade } from './crossfade.ts'

// Static comparison pairs stay visible with no script or no measurement data.
type Score = { mae: number; psnr: number }
type Row = { xCm: number; web: Score; flat: { mae: number; psnr: number | null } }
type Results = { rows: Row[] }

const figure = document.querySelector<HTMLElement>('#camera')!
const frame = figure.querySelector<HTMLElement>('.frames')!
const caption = figure.querySelector('figcaption')!
const direction = (cm: number) => (cm === 0 ? 'Center' : Math.abs(cm) + (cm < 0 ? ' cm left' : ' cm right'))
const signed = (cm: number) => (cm > 0 ? '+' + cm : String(cm).replace('-', '−'))

function table(rows: Row[]) {
  const grid = document.createElement('table')
  grid.createCaption().textContent = 'Mean absolute RGB error and peak signal-to-noise ratio'
  const heading = grid.createTHead().insertRow()
  for (const name of ['Offset', 'WebGL error', 'Flat error', 'WebGL PSNR']) {
    const cell = document.createElement('th')
    cell.scope = 'col'
    cell.textContent = name
    heading.append(cell)
  }
  const body = grid.createTBody()
  for (const { xCm, web, flat } of rows) {
    const row = body.insertRow()
    const label = document.createElement('th')
    label.scope = 'row'
    label.textContent = signed(xCm) + ' cm'
    row.append(label)
    for (const value of [web.mae.toFixed(2), flat.mae.toFixed(2), web.psnr.toFixed(1) + ' dB']) {
      row.insertCell().textContent = value
    }
  }
  document.getElementById('measurements')!.append(grid)
}

function enhance({ rows }: Results) {
  let selected = rows.find((row) => row.xCm === 10)!
  if (!selected) return
  table(rows)
  const controls = document.createElement('div')
  controls.className = 'controls'
  controls.innerHTML = `
    <output aria-live="polite"></output>
    <fieldset>
      <legend>Nine still views <span>· horizontal offset (cm)</span></legend>
      <div class="positions"></div>
    </fieldset>
    <button type="button" aria-pressed="false">Show pixel differences</button>
    <p class="hint" role="status">Taller bars mean more error. Drag the divider to compare.</p>`
  const chart = controls.querySelector<HTMLElement>('.positions')!
  const button = controls.querySelector('button')!
  const value = controls.querySelector('output')!
  const hint = controls.querySelector('.hint')!
  const tags = ['Blender', 'Revised WebGL'].map((label, i) => {
    const tag = document.createElement('span')
    tag.className = 'tag ' + (i ? 'right' : 'left')
    tag.setAttribute('aria-hidden', 'true')
    tag.textContent = label
    return tag
  })
  // Keep the clipping plane in screen space while the pictures zoom together.
  const layer = document.createElement('div')
  layer.className = 'clip'
  const zoom = document.createElement('label')
  zoom.className = 'inspect'
  zoom.innerHTML = `<input type="checkbox" aria-label="Magnify the leaves"/>
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.75"/><path d="m15 15 6 6M7 10h6"/><path class="plus" d="M10 7v6"/></svg>`
  const max = Math.ceil(Math.max(...rows.map((row) => row.web.mae)))
  const line = document.createElement('input')
  line.type = 'range'
  line.min = '0'
  line.max = '100'
  line.value = '50'
  line.setAttribute('aria-label', 'Share of the picture showing Blender')
  function split() {
    frame.style.setProperty('--split', line.value + '%')
    const width = frame.clientWidth,
      left = (width * line.valueAsNumber) / 100
    tags.forEach((tag, i) => {
      const space = (i ? width - left : left) - tag.offsetWidth
      tag.style.opacity = String(Math.min(1, Math.max(0, (space - 21) / 14)))
    })
    line.setAttribute(
      'aria-valuetext',
      line.value + '% Blender, ' + (100 - Number(line.value)) + '% revised WebGL',
    )
  }
  line.addEventListener('input', split)
  // Keep layout writes out of the resize notification cycle on mobile WebKit.
  let splitFrame = 0
  new ResizeObserver(() => {
    cancelAnimationFrame(splitFrame)
    splitFrame = requestAnimationFrame(split)
  }).observe(frame)
  const transition = crossfade(frame)
  line.addEventListener('input', transition.clear)
  zoom.addEventListener('change', transition.clear)

  function capture() {
    if (!figure.classList.contains('enhanced')) return
    const [left, right] = frame.querySelectorAll('img')
    const w = left.naturalWidth,
      h = left.naturalHeight
    const magnified = zoom.querySelector('input')!.checked
    transition.capture(w, h, (ctx) => {
      // The loupe scales each image inside a stationary comparison divider.
      function draw(img: HTMLImageElement) {
        ctx.save()
        if (magnified) {
          ctx.translate(w * 0.37, h * 0.41)
          ctx.scale(2.55, 2.55)
          ctx.translate(-w * 0.37, -h * 0.41)
        }
        ctx.drawImage(img, 0, 0)
        ctx.restore()
      }
      draw(left)
      if (right) {
        ctx.beginPath()
        ctx.rect((w * line.valueAsNumber) / 100, 0, w, h)
        ctx.clip()
        draw(right)
      }
    })
  }

  let version = 0
  function image(kind: 'web' | 'cycles' | 'gap', cm: number) {
    const img = new Image(1068, 720)
    img.className = kind === 'cycles' ? 'reference' : kind
    const alt = {
      web: 'WebGL garden',
      cycles: 'Blender garden',
      gap: 'Absolute RGB differences amplified four times',
    }
    img.alt = alt[kind] + ', ' + direction(cm).toLowerCase()
    img.src = './method/camera/' + kind + '-' + cm + '.avif'
    return img
  }
  let difference = false
  async function show() {
    const request = ++version
    const { xCm, web } = selected
    const views = difference ? [image('gap', xCm)] : [image('cycles', xCm), image('web', xCm)]
    frame.setAttribute('aria-busy', 'true')
    try {
      await Promise.all(views.map((img) => img.decode()))
      if (request !== version) return
      // Only swap a complete, matching pair. Rapid key presses may finish out of order.
      capture()
      figure.classList.add('enhanced')
      if (difference) frame.replaceChildren(views[0], zoom)
      else {
        layer.replaceChildren(views[1])
        frame.replaceChildren(views[0], layer, zoom)
      }
      frame.classList.toggle('difference', difference)
      transition.reveal()
      if (!difference) {
        frame.append(...tags, line)
        split()
      }
      button.textContent = difference ? 'Compare renders' : 'Show pixel differences'
      button.setAttribute('aria-pressed', String(difference))
      const metric = document.createElement('b')
      metric.textContent = web.mae.toFixed(2)
      const offset = document.createElement('span')
      offset.textContent = direction(xCm)
      const description = document.createElement('span')
      description.textContent = 'Mean absolute RGB error out of 255'
      value.replaceChildren(offset, metric, description)
      caption.textContent = difference
        ? 'Brighter colors show larger differences. We multiplied the absolute channel errors by four.'
        : 'Blender Cycles on the left and revised WebGL on the right. Both images use the same camera position.'
      hint.textContent = difference
        ? 'Choose a bar to inspect another position. Taller bars mean more error.'
        : 'Taller bars mean more error. Drag the divider to compare.'
    } catch {
      if (request !== version) return
      // Retain the last complete pair and restore its controls.
      difference = frame.classList.contains('difference')
      selected = displayed
      const prior = chart.querySelector<HTMLInputElement>('input[value="' + displayed.xCm + '"]')!
      prior.checked = true
      hint.textContent = 'That preview could not load. Try again or download the camera data.'
      return
    } finally {
      if (request === version) frame.removeAttribute('aria-busy')
    }
    displayed = selected
  }
  let displayed = selected
  for (const row of rows) {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = 'offset'
    input.value = String(row.xCm)
    input.checked = selected === row
    const name = direction(row.xCm) + ', mean error ' + row.web.mae.toFixed(2)
    input.setAttribute('aria-label', name)
    label.title = name
    label.style.setProperty('--size', (row.web.mae / max) * 100 + '%')
    const bar = document.createElement('span')
    bar.setAttribute('aria-hidden', 'true')
    label.append(input, bar, signed(row.xCm))
    input.addEventListener('change', () => {
      selected = row
      void show()
    })
    chart.append(label)
  }
  button.addEventListener('click', () => {
    difference = !difference
    void show()
  })
  frame.after(controls)
  void show()
}

fetch('./data/sweep.json')
  .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
  .then(enhance)
  .catch(() => {
    caption.textContent =
      'The interactive data is unavailable. The two stills show the camera 10 cm right of center.'
  })
