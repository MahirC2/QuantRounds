import assert from 'node:assert/strict'
import test from 'node:test'
import { bankOverview, calendar, developerRating, gradingStats, overview, skillProfile, traderRating } from '../src/lib/dashboard'
import { filterProblems, filterQuery, readFilters } from '../src/lib/problem-filter'
import type { ProblemSummary } from '../src/lib/problems'
import { traderQuestionProgress } from '../src/lib/question-bank'

const bank: ProblemSummary[] = ['first', 'second', 'third', 'fourth'].map((slug, i) => ({
  slug, title: slug, summary: '', topic: i < 2 ? 'Networking' : 'Market Data', caseCount: 7, difficulty: 'Easy',
}))

test('dashboard and bank use the same distinct statuses, even when practice overlaps grading', () => {
  const progress = {
    saved: new Set(['second']), practiced: new Set(['first', 'second', 'third']),
    attempted: new Set(['first', 'second']), solved: new Set(['first', 'unpublished']),
  }
  const { totals, topics } = overview(bank, progress)
  assert.deepEqual(totals, { Solved: 1, Attempted: 1, Practiced: 1, 'Not started': 1 })
  assert.deepEqual(topics, [
    { topic: 'Market Data', total: 2, solved: 0 }, { topic: 'Networking', total: 2, solved: 1 },
  ])
  function slugs(status: string) {
    const filters = readFilters(new URLSearchParams(filterQuery({ status })), [])
    return filterProblems(bank, filters, progress).map(item => item.slug)
  }
  assert.deepEqual(slugs('Solved'), ['first'])
  assert.deepEqual(slugs('Attempted'), ['second'])
  assert.deepEqual(slugs('Practiced'), ['third'])
  assert.deepEqual(slugs('Not started'), ['fourth'])
  assert.deepEqual(slugs('Unsolved'), ['second', 'third', 'fourth'])
})

test('acceptance counts graded submissions, including repeated attempts', () => {
  const lastSubmittedAt = '2026-03-23T10:20:30Z'
  assert.deepEqual(gradingStats([]), { submissions: 0, accepted: 0, rate: null })
  assert.deepEqual(gradingStats([
    { slug: 'first', attempted: 2, accepted: 2, lastSubmittedAt },
    { slug: 'second', attempted: 1, accepted: 0, lastSubmittedAt },
  ]), { submissions: 3, accepted: 2, rate: 66.7 })
})

test('problem progress combines published questions and leaves the simulator separate', () => {
  const coding = { saved: new Set<string>(), solved: new Set(['first', 'unpublished']), practiced: new Set(['second']) }
  const trading = traderQuestionProgress(new Set(['without-replacement', 'desk-closeout', 'market-making']),
    new Set(['without-replacement', 'at-least-one']), new Set(['desk-closeout']))
  const result = bankOverview(bank, coding, trading)
  assert.equal(result.total, 2004)
  assert.equal(result.development.total, 4)
  assert.equal(result.development.totals.Solved, 1)
  assert.equal(result.trading.total, 2000)
  assert.equal(result.trading.totals.Solved, 2)
  assert.deepEqual(result.totals, { Solved: 3, Attempted: 1, Practiced: 1, 'Not started': 1999 })
  assert.equal(bankOverview([], coding, trading).totals.Solved, 2)
})

test('calendar spans Monday through today in UTC, including leap days, and carries yesterday’s streak', () => {
  const activity = [
    { date: '2024-02-27', count: 1 }, { date: '2024-02-29', count: 8 }, { date: '2024-03-01', count: 3 },
  ]
  const now = new Date('2024-03-01T20:30:00-05:00')
  const { streak, days } = calendar(activity, now)
  assert.equal(streak, 2)
  assert.equal(days.length, 25 * 7 + 6)
  assert.equal(new Date(days[0].date).getUTCDay(), 1)
  assert.deepEqual(days.slice(-3), [
    { date: '2024-02-29', count: 8, level: 4 }, { date: '2024-03-01', count: 3, level: 2 },
    { date: '2024-03-02', count: 0, level: 0 },
  ])
  assert.equal(calendar(activity, new Date('2024-03-03T00:00:00Z')).streak, 0)
  assert.equal(calendar(activity, new Date('2024-03-01T13:00:00Z')).streak, 2)
  assert.equal(calendar([], now).streak, 0)
})

test('long streaks can extend past the visible calendar', () => {
  const now = new Date('2026-04-06T00:00:00Z')
  const activity = Array.from({ length: 200 }, (_, i) => ({
    date: new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10), count: 1,
  }))
  const { streak, days } = calendar(activity, now)
  assert.equal(streak, 200)
  assert.equal(days.length, 176)
})

test('the skill profile counts published coding solutions and completed trading exercises', () => {
  const problems: ProblemSummary[] = [
    ...bank,
    { ...bank[0], slug: 'market-data-debugging', topic: 'Market Data' },
    { ...bank[1], slug: 'order-book-performance', topic: 'Performance' },
  ]
  const result = skillProfile(problems, new Set(['first', 'market-data-debugging', 'unpublished']),
    new Set(['without-replacement', 'market-making', 'unknown-drill']))
  assert.deepEqual(result, [
    { label: 'C++', total: 6, completed: 2 },
    { label: 'Systems', total: 5, completed: 2 },
    { label: 'Trading', total: 2000, completed: 1 },
    { label: 'Mathematics', total: 1001, completed: 1 },
    { label: 'Debugging', total: 1, completed: 1 },
    { label: 'Performance', total: 1, completed: 0 },
  ])
})

test('the developer rating credits first accepts once and uses the UTC calendar month', () => {
  const problems: ProblemSummary[] = [
    bank[0],
    { ...bank[1], difficulty: 'Medium' },
    { ...bank[2], difficulty: 'Hard' },
    bank[3],
  ]
  const solved = new Set(['first', 'second', 'third', 'unpublished'])
  const firstAcceptedAt = new Map([
    ['first', '2026-02-28T23:45:00Z'],
    ['second', '2026-03-01T00:15:00Z'],
    ['unpublished', '2026-03-05T12:00:00Z'],
    ['fourth', '2026-03-05T12:00:00Z'],
  ])
  assert.deepEqual(developerRating(problems, solved, firstAcceptedAt, new Date('2026-03-05T13:00:00Z')),
    { rating: 125, gainedThisMonth: 40 })
  assert.deepEqual(developerRating(problems, solved, firstAcceptedAt, new Date('2026-04-01T00:00:00Z')),
    { rating: 125, gainedThisMonth: 0 })
  assert.deepEqual(developerRating(problems, new Set(), new Map(), new Date('2026-04-01T00:00:00Z')),
    { rating: 0, gainedThisMonth: 0 })
})

test('Trader rating counts graded Trading questions and uses the first correct UTC month', () => {
  const firstCorrectAt = new Map([
    ['without-replacement', '2026-02-28T23:45:00Z'],
    ['at-least-one', '2026-02-28T20:00:00-05:00'],
    ['market-making', '2026-03-05T13:00:00Z'],
  ])
  assert.deepEqual(traderRating(firstCorrectAt, new Date('2026-03-05T13:00:00Z')),
    { rating: 50, gainedThisMonth: 25 })
  assert.deepEqual(traderRating(new Map(), new Date('2026-03-05T13:00:00Z')),
    { rating: 0, gainedThisMonth: 0 })
})
