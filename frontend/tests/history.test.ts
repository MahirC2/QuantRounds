import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchHistoryDetail, fetchHistoryPage, hasNewVerdict, historyDetail, HistoryError, historyPage } from '../src/lib/history'
import { maxSourceBytes } from '../src/lib/submissions'

const entry = {
  id: '971b2d4f-2f67-4d03-b528-5632670218fa',
  slug: 'market-data-gap',
  status: 'ACCEPTED',
  passed: 12, total: 12,
  createdAt: '2026-12-22T10:25:43.995184Z',
  hasSource: true,
} as const
const other = '7aebf18b-2f72-4408-80eb-bf48e3eed500'
const source = 'long long firstGap(...) { return -1; }'
const internal = { owner: 'blocked', expected: 'blocked', program: 'blocked' }

test('progress refreshes once per poll with newly graded submissions, even while others are pending', () => {
  const queued = { ...entry, passed: 0, status: 'QUEUED' } as const
  const running = { ...queued, status: 'RUNNING' } as const
  const another = { ...queued, id: other }
  const waiting = { items: [queued, another], nextCursor: null }
  const grading = { items: [running, another], nextCursor: null }
  const partial = { items: [entry, another], nextCursor: null }
  const done = { items: [entry, { ...entry, id: other }], nextCursor: null }
  assert.equal(hasNewVerdict(undefined, done), false)
  assert.equal(hasNewVerdict(waiting, grading), false)
  assert.equal(hasNewVerdict(grading, partial), true)
  assert.equal(hasNewVerdict(partial, partial), false)
  assert.equal(hasNewVerdict(partial, done), true)
  assert.equal(hasNewVerdict(done, done), false)
  assert.equal(hasNewVerdict(partial, { items: [entry], nextCursor: null }), false)
})

test('list responses only contain metadata, and the detail only adds the requested source', () => {
  const row = { ...entry, source, ...internal }
  assert.deepEqual(historyPage({ items: [row], nextCursor: null, ...internal }), { items: [entry], nextCursor: null })
  assert.deepEqual(historyDetail(row, entry.id), { ...entry, source })
  assert.equal(historyDetail(row, other), undefined)
  const legacy = { ...entry, hasSource: false, source: null }
  assert.deepEqual(historyDetail(legacy, entry.id), legacy)
  assert.equal(historyDetail({ ...legacy, source }, entry.id), undefined)
  assert.equal(historyDetail({ ...entry, source: null }, entry.id), undefined)
  assert.equal(historyDetail({ ...entry, source: 'é'.repeat(maxSourceBytes / 2 + 1) }, entry.id), undefined)
})

test('rejects malformed results, repeated entries, unrelated problems and untrusted cursors', () => {
  const page = { items: [entry], nextCursor: entry.id }
  assert.deepEqual(historyPage(page, entry.slug), page)
  assert.deepEqual(historyPage({ items: [], nextCursor: null }), { items: [], nextCursor: null })
  assert.equal(historyPage(page, 'another-problem'), undefined)
  assert.equal(historyPage({ ...page, nextCursor: other }), undefined)
  assert.equal(historyPage({ ...page, nextCursor: 'not-a-cursor' }), undefined)
  assert.equal(historyPage({ ...page, items: [entry, entry] }), undefined)
  for (const invalid of [{ createdAt: '2026-12-35' }, { hasSource: 'yes' }, { passed: 1 }, { status: 'UNKNOWN' }]) {
    assert.equal(historyPage({ ...page, items: [{ ...entry, ...invalid }] }), undefined)
  }
})

test('history and saved code retain per-run measurements alongside older unmeasured entries', () => {
  const measured = { ...entry, timeMs: 0.012, memoryKiB: 3480 }
  const legacy = { ...entry, id: other, hasSource: false }
  const detail = { ...measured, source, ...internal, stdout: 'private' }
  assert.deepEqual(historyPage({ items: [detail, { ...legacy, timeMs: null, memoryKiB: null }], nextCursor: null }),
    { items: [measured, legacy], nextCursor: null })
  assert.deepEqual(historyDetail(detail, entry.id), { ...measured, source })
})

test('fetches only validated list and detail routes without caching or following redirects', async t => {
  const signal = new AbortController().signal
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    requests.push(url)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.ok(options.signal)
    return Response.json(url.endsWith('/' + entry.id)
      ? { ...entry, source } : { items: [entry], nextCursor: null })
  })
  await fetchHistoryPage('', null, signal)
  await fetchHistoryPage(entry.slug, other, signal)
  assert.equal((await fetchHistoryDetail(entry.id, signal)).source, source)
  await assert.rejects(fetchHistoryDetail('../session', signal), HistoryError)
  await assert.rejects(fetchHistoryPage('foo?bar', null, signal), HistoryError)
  await assert.rejects(fetchHistoryPage('', '//other.test', signal), HistoryError)
  assert.deepEqual(requests, [
    '/api/history', '/api/history?slug=' + entry.slug + '&before=' + other, '/api/history/' + entry.id,
  ])
})

test('failed requests expose a status only and reject mismatched detail responses', async t => {
  const signal = new AbortController().signal
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('private details', { status: 401 }))
  await assert.rejects(fetchHistoryPage('', null, signal), error =>
    error instanceof HistoryError && error.status === 401 && !error.message.includes('private details'))
  fetch.mock.mockImplementation(async () => Response.json({ ...entry, source }))
  await assert.rejects(fetchHistoryDetail(other, signal), error => error instanceof HistoryError && error.status === 503)
})
