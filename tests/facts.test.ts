import { compareSubsets, effects } from '../src/boundary.ts'
import { grove } from '../src/terrain/grove.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const facts = JSON.parse(readFileSync('public/data/results.json', 'utf8'))
const text = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/<(script|style|svg|head)\b[\s\S]*?<\/\1\s*>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

// Every way a measured value may be written on the page.
const known = new Set<string>()
const learn = (value: unknown): void => {
  if (typeof value === 'number') {
    const plain = value.toLocaleString('en-US', { maximumFractionDigits: 4 })
    known.add(plain).add(value.toFixed(0)).add(value.toFixed(1)).add(value.toFixed(2)).add(value.toFixed(4))
    known.add(Math.round(value).toLocaleString('en-US'))
    if (value > 1e6) known.add((value / 1e6).toFixed(1)).add((value / 1e6).toFixed(0))
  } else if (value && typeof value === 'object') Object.values(value).forEach(learn)
}
learn(facts)
const camera = JSON.parse(readFileSync('public/data/sweep.json', 'utf8'))
learn(camera)
const boundary = JSON.parse(readFileSync('public/data/boundary.json', 'utf8'))
learn([boundary, boundary.rows.length, effects(boundary.average)])
const motion = JSON.parse(readFileSync('public/data/motion.json', 'utf8'))
learn(motion)
const spacing = JSON.parse(readFileSync('public/data/spacing.json', 'utf8'))
learn(spacing.reports.map((r: { pairs: unknown[]; increases: number }) => [r.pairs.length, r.increases]))
const transitions = motion.rows.slice(1)
const losses = transitions.filter(
  (row: { changeBefore: number; changeAfter: number }) => row.changeAfter > row.changeBefore,
)
type Offset = { xCm: number; yCm: number; zCm: number }
const distance = (row: Offset) => Math.hypot(row.xCm, row.yCm, row.zCm)
const validation = JSON.parse(readFileSync('public/data/validation.json', 'utf8'))
const nearestValidation = Math.min(...validation.error.rows.map(distance))
const nearestMotion = Math.min(...motion.rows.map(distance))
const maximumRise = Math.max(
  ...transitions.map((r: { changeBefore: number; changeAfter: number }) => r.changeAfter - r.changeBefore),
)
const stageCode = readFileSync('src/engine/stage.ts', 'utf8')
const shaderCode = readFileSync('src/engine/glsl/paint.glsl', 'utf8')
const scaleCm = 100 * Number(stageCode.match(/distanceTo\(SEAT\) \/ ([\d.]+)/)![1])
const band = shaderCode
  .match(/smoothstep\(([\d.]+), ([\d.]+), uStray\)/)!
  .slice(1)
  .map((n) => Number(n) * scaleCm)
const sideGains = boundary.rows
  .filter((r: { signedCm: number }) => Math.abs(r.signedCm) === 8.1)
  .map(
    (r: { errors: { skipGlowOnly: number[]; both: number[] } }) =>
      r.errors.skipGlowOnly.reduce((sum: number, n: number, i: number) => sum + n - r.errors.both[i], 0) / 2,
  )
learn([scaleCm, 100 * (1 - 8.1 / scaleCm), sideGains])
learn([transitions.length, losses.length, maximumRise, nearestMotion, nearestValidation, band])
learn(JSON.parse(readFileSync('public/data/validation-busy.json', 'utf8')))
learn(JSON.parse(readFileSync('public/data/sweep-baseline.json', 'utf8')))
learn(validation)
known.add(String(camera.width)).add(String(camera.height))
for (const resolution of [facts.visible.fromSeat, facts.visible.fromSeat4K, facts.picture]) {
  known.add(String(resolution.width)).add(String(resolution.height))
}
const average = (list: number[]) => list.reduce((a, b) => a + b) / list.length
const wind = JSON.parse(readFileSync('public/data/wind/report.json', 'utf8'))
const subsets = compareSubsets(boundary.rows)
learn(subsets)
for (const { errors } of boundary.rows)
  for (const values of Object.values(errors)) learn(average(values as number[]))
learn(wind.images.sweep.frames - 2)
learn(wind.images.sweep.summary.windCut.failures)
const minutes = (seconds: number) => [Math.floor(seconds / 60), Math.floor(seconds % 60)]
for (const seconds of [average(facts.render.original.seconds), average(facts.render.found.seconds)]) {
  known.add(String(Math.round(seconds)))
  minutes(seconds).forEach((v) => known.add(String(v)))
}
for (const { version } of facts.engines)
  version.match(/\d[\d,]*(?:\.\d+)?/g).forEach((v: string) => known.add(v))
known.add(String(Math.floor(100 - facts.visible.fromSeat.percent)))
known.add(String(Math.round(100 * (facts.render.limitLevels / facts.render.noiseLevels - 1))))
// Names, screen sizes and round figures of speech, which are not results.
for (const word of ['3', '100', '60', '1080', '4', '64', '03', '255', '18']) known.add(word)

for (const file of ['index.html', 'garden.html', 'method.html', 'src/ui/labels.ts'])
  test(`${file} quotes only measured numbers`, () => {
    const source = file.endsWith('.ts')
      ? [...readFileSync(file, 'utf8').matchAll(/(?:title|detail): '([^']+)'/g)].map((m) => m[1]).join(' ')
      : text(file)
    const quoted = source.match(/\d[\d,]*(?:\.\d+)?/g) ?? []
    assert.ok(quoted.length >= (file === 'index.html' ? 4 : 6))
    for (const number of quoted)
      assert.ok(
        known.has(number.replace(/,$/, '')),
        `${file} says ${number}, which is missing from the measurements`,
      )
  })

test('the counter uses the measured steps', () => {
  const source = readFileSync('src/main.ts', 'utf8')
  assert.match(source, new RegExp(`all = ${facts.scene.triangles},`))
  assert.match(source, new RegExp(`needed = ${facts.visible.withHeadMovementAndReflection.triangles},`))
})

test('the lantern sky really is cheaper than eight originals', () => {
  assert.ok(facts.lantern.sky.triangles < facts.lantern.sky.eightOriginals)
  assert.match(
    readFileSync('src/engine/trials.ts', 'utf8'),
    new RegExp(`count = ${facts.lantern.sky.lanterns}\\)`),
  )
})

test('no page uses long dashes', () => {
  for (const file of [
    'index.html',
    'garden.html',
    'method.html',
    'platform.html',
    'wind.html',
    'credits.html',
    'src/ui/labels.ts',
    'src/ui/compare.ts',
  ])
    assert.doesNotMatch(readFileSync(file, 'utf8'), /[\u2013\u2014]/)
})

test('the pages offer one contact address, no code download, and say it is early', () => {
  for (const file of ['index.html', 'garden.html', 'method.html', 'platform.html']) {
    const page = readFileSync(file, 'utf8')
    assert.doesNotMatch(page, /github\.com|Get the code/i)
    for (const [, address] of page.matchAll(/mailto:([^"]+)/g))
      assert.equal(address, 'contact@unoxyrich.ccwu.cc')
    assert.match(page, /in early development/)
  }
})

test('the platform distinguishes planned integrations from released software', () => {
  const site = text('platform.html')
  for (const term of ['Blender', 'Unity', 'Unreal Engine', 'source forks', 'simulation', 'open-source']) {
    assert.ok(site.includes(term), term)
  }
  assert.match(site, /Planned integrations/)
  assert.match(site, /How we’ll evaluate the search/)
  assert.match(site, /No plugin release is available yet/)
  const pages = ['index.html', 'garden.html', 'method.html', 'platform.html'].map(text)
  assert.ok(pages.every((page) => page.includes('Research')))
  for (const page of pages)
    assert.doesNotMatch(page, /25% (lower|less)|for AI labs|we need (?:access to )?[^.]{0,30}AI models?/i)
})

test('the home and rendering pages distinguish frame errors from transition errors', () => {
  assert.ok(motion.rows.every((r: { before: number; after: number }) => r.after < r.before))
  assert.equal(motion.rows[0].changeBefore, null)
  assert.equal(motion.rows[0].changeAfter, null)
  assert.ok(text('index.html').includes('all ' + motion.rows.length + ' frames'))
  assert.ok(text('index.html').includes(losses.length + ' of the ' + transitions.length + ' steps'))
  assert.ok(text('method.html').includes(losses.length + ' of ' + transitions.length + ' transitions'))
})

test('the motion errors cluster at the ends and the camera path misses the fade', () => {
  assert.deepEqual(
    losses.map((r: { frame: number }) => r.frame),
    [1, 2, 3, 4, 5, 6, 42, 43, 44, 45, 46, 47],
  )
  assert.ok(nearestMotion > band[1] && nearestValidation > band[1])
  for (const n of [nearestMotion, nearestValidation])
    assert.ok(text('method.html').includes(n.toFixed(2) + ' cm'))
  assert.ok(text('method.html').includes(band.map((n) => n.toFixed(1)).join(' and ') + ' cm'))
  assert.ok(text('method.html').includes(maximumRise.toFixed(4)))
  assert.ok(text('platform.html').includes(nearestMotion.toFixed(2) + ' cm'))
})

test('the tree starts with the measured full geometry and the fallback artwork is present', () => {
  const markup = readFileSync('platform.html', 'utf8')
  assert.ok(markup.includes(grove(2).triangles.toLocaleString('en-US') + ' triangles'))
  for (const page of ['index.html', 'platform.html']) {
    const source = readFileSync(page, 'utf8')
    assert.doesNotMatch(source, /access request|sculpture|optics/i)
    const plates = [...source.matchAll(/(?:src|srcset)="\.\/(terrain\/\w+\.webp)"/g)]
    assert.ok(plates.length >= 2)
    for (const [, path] of plates) assert.ok(readFileSync('public/' + path).length > 5000, path)
  }
})

test('the camera budget comparison enumerates distinct sets and averages both references', () => {
  assert.equal(
    subsets.reduce((sum, bin) => sum + bin.total, 0),
    2 ** boundary.rows.length - 1,
  )
  assert.deepEqual(subsets[3], { total: 286, reversed: 131, tied: 0 })
  assert.equal(subsets[1].reversed, 7)
  assert.equal(subsets.at(-1)!.reversed, 0)
  const panel = text('method.html')
  assert.ok(panel.includes(subsets[3].reversed + ' of ' + subsets[3].total + ' sets'))
  assert.ok(text('platform.html').includes(subsets[3].reversed + ' of the ' + subsets[3].total + ' ways'))
  for (const row of boundary.rows) {
    const { fadeOnly, skipGlowOnly, both } = row.errors
    assert.ok(average(both) <= Math.min(average(fadeOnly), average(skipGlowOnly)))
    if (row.signedCm === 3.6 || row.signedCm === 5.7) {
      const sign = row.signedCm === 3.6 ? 1 : -1
      for (const i of [0, 1]) assert.equal(Math.sign(fadeOnly[i] - skipGlowOnly[i]), sign)
      assert.ok(panel.includes(average(skipGlowOnly).toFixed(2) + ' versus ' + average(fadeOnly).toFixed(2)))
    }
  }
})

test('Unity conclusions keep the two paths, timing scope and rejections distinct', () => {
  const report = text('wind.html')
  assert.equal(wind.hardware, 'Apple M4 Max')
  assert.equal(wind.samples, 35136)
  assert.equal(wind.return.passes, 0)
  assert.equal(wind.images.return.frames, 36)
  const rows = wind.images.sweep.rows
  const failures = rows
    .slice(2)
    .filter((r: { windCut: { changed: number } }) => r.windCut.changed > wind.images.sweep.pixels * 0.01)
  assert.equal(failures.length, 49)
  for (const page of ['index.html', 'platform.html', 'wind.html'])
    assert.ok(text(page).includes(failures.length + ' of ' + (rows.length - 2) + ' views'))
  for (const arm of ['windCut', 'narrow', 'indexed']) {
    assert.equal(wind.images.sweep.summary[arm].endpointMatches, 2)
    const result = wind.return.regions.full.results[arm]
    assert.equal(result.pass, false)
    const summary = wind.images.return.summary[arm]
    assert.ok(
      report.includes(
        (100 * Math.abs(result.gain)).toFixed(2) +
          '% ' +
          (result.gain > 0 ? 'lower' : 'higher') +
          ' ' +
          summary.maxStill.toFixed(2) +
          ' ' +
          summary.maxMotion.toFixed(2),
      ),
    )
  }
  assert.ok(report.includes((100 * wind.return.gates.speed).toFixed(2) + '%'))
  assert.ok(report.includes('command buffer'))
  assert.ok(report.includes('We chose the changes ourselves'))
  const trials = wind.sweep.map(
    (trial: { stats: { overlap: { comparison: Record<string, number> } } }) => trial.stats.overlap.comparison,
  )
  const sum = (name: string) => trials.reduce((t: number, r: Record<string, number>) => t + r[name], 0)
  assert.ok(report.includes('in all ' + sum('lowerOnSwitch') + ' blocks'))
  assert.ok(report.includes('helped in ' + sum('lowerWithoutWind')))
  const gains = wind.return.regions.full.results.windCut.gains
  assert.ok(
    report.includes(
      (100 * Math.min(...gains)).toFixed(1) + '% to ' + (100 * Math.max(...gains)).toFixed(1) + '%',
    ),
  )
})

test('overview preserves the studio mission and links the real garden finale', () => {
  const main = readFileSync('index.html', 'utf8')
  assert.match(main, /Shorter renders\.<br \/>Smoother games\./)
  assert.match(main, /free, open-source tools/)
  assert.ok(text('index.html').includes('Open source for everyone.'))
  assert.match(main, /href="\.\/garden\.html#play"/)
  assert.match(main, /href="\.\/wind\.html"/)
  assert.ok(text('index.html').includes('on the hardware they own'))
})
