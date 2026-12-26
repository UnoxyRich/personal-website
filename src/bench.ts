// Mobile navigation is fully expanded if scripting is unavailable.
const topBar = document.querySelector('header')!
const menu = topBar.querySelector<HTMLButtonElement>('.menu')!
const nav = topBar.querySelector('nav')!
const small = matchMedia('(max-width: 50rem)')

function setOpen(open: boolean) {
  menu.setAttribute('aria-expanded', String(open))
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation')
  nav.hidden = small.matches && !open
}
function resize() {
  menu.hidden = !small.matches
  setOpen(false)
}
menu.addEventListener('click', () => setOpen(nav.hidden === true))
small.addEventListener('change', resize)
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && small.matches && !nav.hidden) {
    setOpen(false)
    menu.focus()
  }
})
document.addEventListener('click', (event) => {
  if (small.matches && !menu.contains(event.target as Node)) setOpen(false)
})
topBar.addEventListener('focusout', (event) => {
  if (event.relatedTarget && !topBar.contains(event.relatedTarget as Node)) setOpen(false)
})
resize()
export {}
