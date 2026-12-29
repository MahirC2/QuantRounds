import assert from 'node:assert/strict'
import test from 'node:test'
import { hrtPrepId, hrtPrepSections } from '../src/lib/hrt-prep'
import { pathModules, pathProblemHref, pathProgress } from '../src/lib/learning-path'
import { readBundledProblems } from '../src/lib/problem-source'
import { toSummary } from '../src/lib/problems'

test('the Quant Developer path uses distinct published problems in curriculum order', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
  const modules = pathModules([...catalog].reverse())
  const slugs = modules.flatMap(module => module.problems.map(problem => problem.slug))
  assert.deepEqual(modules.map(module => module.title), [
    'C++ Performance', 'Market Data & Networking', 'Exchange Mechanics',
  ])
  assert.equal(slugs.length, 20)
  assert.equal(new Set(slugs).size, slugs.length)
  assert.equal(slugs[0], 'cache-lines-touched')
  assert.equal(pathProblemHref(slugs[0]), '/problems/cache-lines-touched?path=quant-developer')
})

test('Continue skips solved and unpublished exercises and stops at completion', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
    .filter(problem => problem.slug !== 'lru-cache-misses')
  const modules = pathModules(catalog)
  const solved = new Set(['cache-lines-touched', 'lru-cache-misses', 'quietest-window'])
  const progress = pathProgress(modules, solved)
  assert.equal(progress.total, 19)
  assert.equal(progress.solved, 2)
  assert.equal(progress.next?.slug, 'ring-buffer-overruns')

  const all = pathProgress(modules, new Set(catalog.map(problem => problem.slug)))
  assert.equal(all.solved, all.total)
  assert.equal(all.next, undefined)
  assert.deepEqual(pathProgress(pathModules([]), solved), { total: 0, solved: 0, next: undefined })
})

test('HRT practice keeps its own order and uses shared solves for published exercises', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
    .filter(problem => problem.slug !== 'lru-cache-misses')
  const sections = hrtPrepSections(catalog)
  assert.deepEqual(sections.map(section => section.title), ['Coding', 'Debugging', 'Technical Design'])
  const progress = pathProgress(sections, new Set(['market-data-gap', 'lru-cache-misses', 'latency-percentile']))
  assert.equal(progress.total, 5)
  assert.equal(progress.solved, 1)
  assert.equal(progress.next?.slug, 'ring-buffer-overruns')
  assert.equal(pathProblemHref('ring-buffer-overruns', hrtPrepId), '/problems/ring-buffer-overruns?path=hrt-software-engineering')
})
