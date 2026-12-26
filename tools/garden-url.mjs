// The garden was served at the root in earlier builds. Locate it without
// starting the homepage renderer in a benchmark tab.
export async function gardenURL(page, base) {
  const address = new URL(base)
  if (!address.pathname.endsWith('/') && !address.pathname.endsWith('/index.html')) return base
  const candidate = new URL('garden.html', address)
  candidate.search = address.search
  candidate.hash = address.hash
  const response = await page.request.get(candidate.href)
  try {
    return response.ok() && (await response.text()).includes('id="stage"') ? candidate.href : base
  } finally {
    await response.dispose()
  }
}
