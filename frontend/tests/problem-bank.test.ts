import assert from 'node:assert/strict'
import test from 'node:test'
import { getCatalog, getProblem, lockedProblem, readBundledProblems } from '../src/lib/problem-source'
import { difficulties, toProblem, toSummary } from '../src/lib/problems'
import { filterProblems, filterQuery, readFilters, topicsOf } from '../src/lib/problem-filter'
import { hrtPrepSlugs } from '../src/lib/hrt-prep'
import { questionBank, traderQuestions } from '../src/lib/question-bank'
import { freeQuestionCounts, questionTier } from '../src/lib/question-access'
import { assessmentSlugs } from '../src/lib/assessment'
import generatedCatalog from '../content/trading-catalog.json'

test('the public bundle preserves original links and supplies a unique, runnable catalog', async () => {
  const entries = await readBundledProblems()
  const catalog = entries.map(toSummary)
  assert.deepEqual(catalog.slice(0, 5).map(p => p.slug), [
    'market-data-gap', 'tightest-spread', 'latency-percentile', 'ring-buffer-overruns', 'sweep-the-book',
  ])
  assert.equal(catalog.length, 702)
  assert.deepEqual(entries.map(p => p.position), Array.from({ length: 702 }, (_, index) => index + 1))
  assert.equal(new Set(entries.map(p => p.slug)).size, entries.length)
  assert.ok(topicsOf(catalog).length >= 6)
  for (const entry of entries) {
    const problem = toProblem(entry)
    assert.ok(problem.cases.length >= 7)
    assert.ok(problem.starter.includes(entry.functionName + '('))
    assert.ok(problem.reference.includes(entry.functionName + '('))
    assert.ok(!('cases' in toSummary(entry)))
    assert.ok(!('reference' in toSummary(entry)))
    assert.equal(problem.position, entry.position)
    assert.equal(toSummary(entry).position, entry.position)
  }
  assert.throws(() => toProblem({ ...entries[0], functionName: 'bad()' }))
  assert.throws(() => toProblem({ ...entries[0], cases: [{ input: '1); bad()', expected: '0' }] }))
})

test('shareable queries combine keywords, topic, difficulty, status and local bookmarks', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
  const progress = { saved: new Set(['market-data-gap', 'tightest-spread']), solved: new Set(['tightest-spread']) }
  const filters = readFilters(new URLSearchParams('q=GAP+exchange&difficulty=Easy&topic=Market+Data&saved=1&status=Unsolved&sort=Title'), topicsOf(catalog))
  assert.deepEqual(readFilters(new URLSearchParams(filterQuery(filters)), topicsOf(catalog)), filters)
  assert.deepEqual(filterProblems(catalog, filters, progress).map(item => item.slug), ['market-data-gap'])
  assert.deepEqual(filterProblems(catalog, { ...filters, status: 'Solved' }, progress), [])
  assert.deepEqual(filterProblems(catalog, { ...filters, topic: 'Order Books' }, progress), [])
  const saved = { ...filters, q: '', topic: '', status: '' }
  assert.deepEqual(filterProblems(catalog, saved, progress).map(item => item.slug), ['market-data-gap', 'tightest-spread'])
  progress.saved.delete('market-data-gap')
  assert.equal(filterProblems(catalog, saved, progress).length, 1)
  assert.equal(filterProblems(catalog, saved, progress, 'market-data-gap').length, 2)
})

test('the Free filter includes 200 Trading questions and 12 C++ challenges', async () => {
  const catalog = questionBank((await readBundledProblems()).map(toSummary))
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  const topics = topicsOf(catalog)
  const tierFilters = readFilters(new URLSearchParams('access=Free'), topics)
  const free = filterProblems(catalog, tierFilters, progress)
  assert.deepEqual(readFilters(new URLSearchParams(filterQuery(tierFilters)), topics), tierFilters)
  assert.equal(free.filter(question => question.track === 'trading').length, freeQuestionCounts.trading)
  assert.equal(free.filter(question => question.track === 'development').length, freeQuestionCounts.development)
  assert.deepEqual(freeQuestionCounts, { trading: 200, development: 12 })
  assert.equal(filterProblems(catalog, { ...tierFilters, access: 'Pro' }, progress).length, catalog.length - 212)
  assert.ok(assessmentSlugs.every(slug => questionTier('development', slug) === 'Free'))

  const paid = generatedCatalog.filter(({ id }) => questionTier('trading', id) === 'Pro')
  assert.ok(paid.length > 0)
  assert.ok(paid.every(item => !item.summary && !('question' in item) && !('explanation' in item)))
})

test('invalid filters are dropped and sorting never mutates the source', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
  const filters = readFilters(new URLSearchParams('topic=nope&sort=invalid&saved=0&status=x&difficulty=unknown'), topicsOf(catalog))
  assert.equal(filterQuery(filters), '')
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  const sorted = filterProblems(catalog, { ...filters, sort: 'Difficulty' }, progress)
  assert.equal(sorted.at(-1)?.difficulty, 'Hard')
  const byName = filterProblems(catalog, { ...filters, sort: 'Title' }, progress)
  assert.equal(byName[0].title, catalog.map(item => item.title).sort()[0])
  assert.equal(catalog[0].slug, 'market-data-gap')
})

test('shared bank filters and sorting use Trading difficulty and preserve C++ navigation', async () => {
  const coding = (await readBundledProblems()).map(toSummary)
  const catalog = questionBank(coding)
  assert.deepEqual(catalog.slice(0, 4).map(item => item.track), ['development', 'trading', 'development', 'trading'])
  assert.deepEqual(questionBank([]), traderQuestions)
  const topics = topicsOf(catalog)
  const progress = {
    saved: new Set(['trader:without-replacement']),
    solved: new Set<string>(),
    attempted: new Set(['trader:without-replacement']),
  }
  const trader = readFilters(new URLSearchParams('track=trading&q=orders&status=Attempted&saved=1&difficulty=Easy'), topics)
  assert.equal(trader.difficulty, 'Easy')
  assert.deepEqual(filterProblems(catalog, trader, progress).map(item => item.slug), ['trader:without-replacement'])
  assert.deepEqual(filterProblems(catalog, { ...trader, difficulty: 'Medium' }, progress), [])
  assert.deepEqual(readFilters(new URLSearchParams(filterQuery(trader)), topics), trader)
  const sortedTrading = readFilters(new URLSearchParams('track=trading&sort=Difficulty'), topics)
  assert.equal(sortedTrading.sort, 'Difficulty')
  assert.deepEqual(filterProblems(traderQuestions, sortedTrading, progress).map(item => item.difficulty),
    difficulties.flatMap(level => traderQuestions.filter(item => item.difficulty === level).map(() => level)))
  const all = readFilters(new URLSearchParams('sort=Difficulty'), topics)
  const sorted = filterProblems(catalog, all, progress)
  assert.equal(sorted.at(-1)?.difficulty, 'Hard')
  assert.deepEqual(sorted.filter(item => item.track === 'trading'), filterProblems(traderQuestions, sortedTrading, progress))
  const developer = readFilters(new URLSearchParams('track=development&q=gap'), topics)
  assert.deepEqual(
    filterProblems(catalog, developer, progress).map(({ slug }) => slug),
    filterProblems(coding, developer, progress).map(({ slug }) => slug),
  )
})

test('company queries match the company’s sourced prep exercises and combine with track and difficulty', async () => {
  const catalog = questionBank((await readBundledProblems()).map(toSummary))
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  const filters = readFilters(new URLSearchParams('company=Hudson+River+Trading'), topicsOf(catalog))
  const matches = filterProblems(catalog, filters, progress)
  assert.deepEqual(matches.map(({ slug }) => slug).sort(), hrtPrepSlugs.toSorted())
  assert.equal(filterQuery(filters), '?company=Hudson+River+Trading')
  assert.deepEqual(filterProblems(catalog, { ...filters, track: 'trading' }, progress), [])
  assert.deepEqual(filterProblems(catalog, { ...filters, difficulty: 'Easy' }, progress),
    matches.filter(question => question.difficulty === 'Easy'))
  assert.deepEqual(filterProblems(catalog, { ...filters, company: '', q: 'hudson river trading' }, progress), matches)
})

test('firm filters distinguish a published example from a candidate report', async () => {
  const catalog = questionBank((await readBundledProblems()).map(toSummary))
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  for (const [company, slug] of [
    ['Jane Street', 'bounded-memoization'],
    ['Citadel', 'median-of-a-growing-stream'],
  ]) {
    const filters = readFilters(new URLSearchParams({ company, track: 'development' }), topicsOf(catalog))
    assert.equal(filters.company, company)
    assert.deepEqual(filterProblems(catalog, filters, progress).map(item => item.slug), [slug])
  }
})

test('the final numbered questions can be searched and page links preserve filters', async () => {
  const catalog = questionBank((await readBundledProblems()).map(toSummary))
  const topics = topicsOf(catalog)
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  for (const [q, end] of [['d 702', 702], ['#T-2000', 2000]] as const) {
    const filters = readFilters(new URLSearchParams({ q, page: '7' }), topics)
    assert.equal(filterQuery(filters), `?q=${encodeURIComponent(q).replace('%20', '+')}&page=7`)
    assert.deepEqual(filterProblems(catalog, filters, progress).map(question => question.position), [end])
  }
  for (const page of ['1', '-1', '2.5', '999999999999999999']) {
    assert.equal(readFilters(new URLSearchParams({ page }), topics).page, undefined)
  }
})

test('a managed deployment respects missing, unpublished and unavailable API results', async t => {
  const original = process.env.BACKEND_URL
  process.env.BACKEND_URL = 'http://bank.test'
  t.after(() => {
    if (original === undefined) delete process.env.BACKEND_URL
    else process.env.BACKEND_URL = original
  })
  const [entry] = await readBundledProblems()
  const legacy = toSummary(entry)
  delete legacy.position
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL, _init?: RequestInit) => {
    assert.equal(url.origin, 'http://bank.test')
    assert.equal(_init?.cache, 'no-store')
    if (url.pathname === '/api/problems') return Response.json([legacy])
    if (url.pathname === '/api/problems/' + entry.slug) return Response.json(entry)
    return new Response(null, { status: 404 })
  })
  assert.deepEqual(await getCatalog(), [toSummary(entry)])
  assert.deepEqual(await getProblem(entry.slug), toProblem(entry))
  assert.equal(await getProblem('tightest-spread'), undefined)
  assert.equal(await getProblem('../me'), undefined)
  assert.equal(fetch.mock.callCount(), 3)
  fetch.mock.mockImplementation(async (_url: URL, init?: RequestInit) => {
    if (new Headers(init?.headers).get('cookie') === 'QRSESSION=member-session') return Response.json(entry)
    return new Response(null, { status: 402 })
  })
  assert.equal(await getProblem(entry.slug), lockedProblem)
  assert.deepEqual(await getProblem(entry.slug, 'QRSESSION=member-session'), toProblem(entry))
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }))
  assert.equal(await getCatalog(), null)
  assert.equal(await getProblem(entry.slug), null)
})
