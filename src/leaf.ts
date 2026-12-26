// The original 1824 × 600 study has three 600 px crops and two 12 px gutters.
// Reuse the decoded strip so all three windows sample the same coordinates.
const panel = document.querySelector<HTMLElement>('.leaf')!
const panes = panel.querySelector<HTMLElement>('.crops')!
const source = panes.querySelector('img')!
const magnify = panel.querySelector<HTMLInputElement>('input')!

function setup() {
  const tiles = [1, 2].map((index) => {
    const tile = document.createElement('div')
    const part = source.cloneNode() as HTMLImageElement
    part.alt = ''
    part.style.left = -102 * index + '%'
    const target = document.createElement('span')
    target.append(part)
    tile.append(target)
    return tile
  })
  panes.append(...tiles)
  panel.classList.add('aligned')
  panel.querySelector<HTMLElement>('.loupe')!.hidden = false
  let x = 0.5,
    y = 0.5
  const move = (u: number, v: number) => {
    const clamp = (n: number) => Math.max(0, Math.min(n, 1))
    x = clamp(u)
    y = clamp(v)
    panes.style.setProperty('--target', x * 100 + '% ' + y * 100 + '%')
  }
  const point = (event: PointerEvent) => {
    if (!magnify.checked || !(event.target instanceof Element)) return
    const box = event.target.closest('.crops>div')?.getBoundingClientRect()
    if (box) move((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height)
  }
  panes.addEventListener('pointermove', point)
  panes.addEventListener('pointerdown', point)
  magnify.addEventListener('change', () => move(0.5, 0.5))
  magnify.addEventListener('keydown', (event) => {
    if (!magnify.checked) return
    switch (event.key) {
      case 'ArrowLeft':
        move(x - 0.08, y)
        break
      case 'ArrowRight':
        move(x + 0.08, y)
        break
      case 'ArrowUp':
        move(x, y - 0.08)
        break
      case 'ArrowDown':
        move(x, y + 0.08)
        break
      case 'Home':
        move(0.5, 0.5)
        break
      default:
        return
    }
    event.preventDefault()
  })
}
setup()
export {}
