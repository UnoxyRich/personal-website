// Keep the downloadable file and the in-page notices in sync. If this
// request is unavailable each disclosure still links to the original file.
const disclosures = document.querySelectorAll<HTMLDetailsElement>('details[data-notice]')
async function loadNotices() {
  const res = await fetch('./third-party.txt')
  if (!res.ok) return
  const source = (await res.text()).replaceAll('\r\n', '\n')
  for (const entry of disclosures) {
    const id = entry.dataset.notice!
    const start = source.indexOf('--- ' + id + ' / ')
    const end = source.indexOf('\n--- end ' + id + ' ---', start)
    if (start < 0 || end < 0) continue
    const body = source.slice(source.indexOf('\n', start), end).trim()
    if (body) entry.querySelector('pre')!.textContent = body
  }
}
void loadNotices().catch(() => {})

const contents = Array.from(document.querySelectorAll<HTMLAnchorElement>('.chapters a')).map((link) => ({
  link,
  section: document.getElementById(link.hash.slice(1))!,
}))
let selected: HTMLAnchorElement | undefined
function highlight() {
  let active = contents[0].link
  for (const { link, section } of contents)
    if (section.getBoundingClientRect().top < innerHeight * 0.32) active = link
  if (active === selected) return
  selected?.removeAttribute('aria-current')
  active.setAttribute('aria-current', 'location')
  selected = active
}
addEventListener('scroll', highlight, { passive: true })
addEventListener('resize', highlight)
highlight()

let collapsed: HTMLDetailsElement[] = []
addEventListener('beforeprint', () => {
  collapsed = Array.from(disclosures).filter((entry) => !entry.open)
  for (const entry of collapsed) entry.open = true
})
addEventListener('afterprint', () => {
  for (const entry of collapsed) entry.open = false
})
export {}
