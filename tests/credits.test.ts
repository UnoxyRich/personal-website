import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (name: string) => readFileSync(name, 'utf8')
const raw = read('public/third-party.txt')
const page = read('credits.html')
const normalize = (text: string) => text.trim().replace(/\s+/g, ' ')
test('the credits page exposes each plain text notice once', () => {
  const ids = [...page.matchAll(/data-notice="([a-z]+)"/g)].map((m) => m[1])
  assert.equal(ids.length, 11)
  assert.equal(new Set(ids).size, ids.length)
  const plain = [...raw.matchAll(/^--- ([a-z]+) \/ .+ ---$/gm)].map((m) => m[1])
  assert.deepEqual(new Set(plain), new Set(ids))
  for (const key of ids) {
    assert.equal(raw.split('--- end ' + key + ' ---').length, 2)
  }
  for (const name of ['index', 'method', 'platform', 'garden', 'wind'])
    assert.match(read(name + '.html'), /href="\.\/credits.html"/)
})
test('local package notices stay intact and legacy credits remain separate', () => {
  const source = normalize(raw)
  for (const target of [
    'three/LICENSE',
    'meshoptimizer/LICENSE.md',
    '@fontsource-variable/archivo/LICENSE',
    'pngjs/LICENSE',
    'playwright-core/NOTICE',
    'playwright-core/LICENSE',
    'typescript/LICENSE',
  ]) {
    assert.ok(source.includes(normalize(read('node_modules/' + target))), target)
  }
  const core = read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0]
  assert.ok(source.includes(normalize(core.slice(core.indexOf('MIT License')))))
  assert.match(source, /Earlier editions of the site =+ Previous editions used Anime.js/)
  assert.ok(source.includes('Charlotte Baglioni') && source.includes('Rob Tuytel'))
  assert.equal(read('public/data/results.json').match(/Blue hour/g)?.length, 8)
  assert.ok(source.includes('Scene 09 is Nightfall.'))
})
