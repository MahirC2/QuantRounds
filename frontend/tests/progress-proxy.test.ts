import assert from 'node:assert/strict'
import test from 'node:test'
import { proxyProgress } from '../src/lib/progress-proxy'
import { proxySubmission } from '../src/lib/submission-proxy'
import { enqueue } from '../src/lib/submit-client'

const accountId = '6b95c143-a83a-4729-8b42-da06004ad840'
const id = '035562fe-4ad2-4b47-a19e-e0b865d46278'
const slug = 'market-data-gap'
const draft = 'long long firstGap(...) { return -1; }'
const when = '2026-12-30T10:25:43.123456Z'
const patch = { accountId, revision: 0, draft, bookmarked: false }
const item = { slug, draft, bookmarked: false, practiced: true, revision: 1, updatedAt: when }
const count = { slug, attempted: 3, accepted: 2, lastSubmittedAt: when }
const day = { date: '2026-12-30', count: 3 }
const queued = { id, slug, status: 'QUEUED', passed: 0, total: 12 }
const entry = { ...queued, createdAt: when, hasSource: true }
const privateData = { program: 'internal', expected: 'private', token: 'private' }

function request(path: string, method = 'GET', body?: unknown) {
  return new Request('http://localhost/api/' + path, {
    method, body: JSON.stringify(body),
    headers: {
      Cookie: 'ignored=first; QRSESSION=abc-1; ignored=last', Authorization: 'ignored',
      'Content-Type': 'application/json; charset=UTF-8', 'X-CSRF-TOKEN': 'test',
    },
  })
}

const write = (body: unknown = patch) => request('progress/' + slug, 'PUT', body)

test('progress and history reject unsupported methods, malformed filters, missing sessions and unsafe writes locally', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response())
  const absentCookie = request('progress')
  absentCookie.headers.delete('Cookie')
  const missingCsrf = write()
  missingCsrf.headers.delete('X-CSRF-TOKEN')
  const unsupported = write()
  unsupported.headers.set('Content-Type', 'text/plain')
  const invalid = [
    [request('other'), 404], [request('progress', 'POST'), 405],
    [request('progress/' + slug), 405], [request('history/' + id, 'PUT'), 405],
    [request('history/' + id + '/source'), 404], [request('progress/foo%2Fbar', 'PUT', patch), 404],
    [request('history?slug=one/two'), 400], [request('history?before=bad'), 400],
    [absentCookie, 401], [missingCsrf, 403], [unsupported, 400],
    [write({ ...patch, accountId: 'not-an-account' }), 400], [write({ accountId, revision: 0 }), 400],
    [write({ ...patch, revision: -1 }), 400], [write({ ...patch, revision: 1.5 }), 400],
    [write({ ...patch, practiced: 'yes' }), 400], [write({ ...patch, bookmarked: 1 }), 400],
    [write({ ...patch, draft: 123 }), 400], [write({ ...patch, draft: 'é'.repeat(16385) }), 413],
    [write({ ...patch, padding: 'x'.repeat(128 * 1024) }), 413],
  ] as const
  for (const [input, expected] of invalid) assert.equal((await proxyProgress(input)).status, expected)
  assert.equal(upstream.mock.callCount(), 0)
})

test('progress reads and history filter queries preserve only the session and projected fields', async t => {
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    paths.push(url.pathname + url.search)
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    assert.deepEqual(Object.fromEntries(new Headers(init.headers)), { cookie: 'QRSESSION=abc-1' })
    const payload = url.pathname === '/api/progress'
      ? { accountId, items: [{ ...item, ...privateData }], counts: [{ ...count, ...privateData }], activity: [{ ...day, ...privateData }] }
      : url.pathname === '/api/history'
        ? { items: [{ ...entry, ...privateData, source: draft }], nextCursor: null }
        : { ...entry, source: draft }
    return Response.json({ ...payload, ...privateData }, { headers: { 'Set-Cookie': 'ignored=private' } })
  })
  const reads = [
    ['progress?accountId=other', { accountId, items: [item], counts: [count], activity: [day] }],
    ['history?accountId=other&slug=' + slug + '&before=' + accountId, { items: [entry], nextCursor: null }],
    ['history/' + id + '?unused=true', { ...entry, source: draft }],
  ] as const
  for (const [path, payload] of reads) {
    const response = await proxyProgress(request(path))
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Set-Cookie'), null)
    assert.match(response.headers.get('Cache-Control')!, /private, no-store/)
    assert.deepEqual(await response.json(), payload)
  }
  assert.deepEqual(paths, ['/api/progress', '/api/history?slug=' + slug + '&before=' + accountId, '/api/history/' + id])
})

test('draft writes only forward expected fields, session and CSRF, preserving explicit empty and null drafts', async t => {
  const writes: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.pathname, '/api/progress/' + slug)
    assert.equal(init.method, 'PUT')
    assert.deepEqual(Object.fromEntries(new Headers(init.headers)), {
      cookie: 'QRSESSION=abc-1', 'content-type': 'application/json', 'x-csrf-token': 'test',
    })
    const body = JSON.parse(String(init.body))
    writes.push(body)
    return Response.json({ ...item, draft: body.draft, ...privateData })
  })
  for (const value of [draft, '', null]) {
    const response = await proxyProgress(write({ ...patch, draft: value, accepted: true, owner: 'other' }))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ...item, draft: value })
  }
  assert.deepEqual(writes, [patch, { ...patch, draft: '' }, { ...patch, draft: null }])
})

test('conflicts are never retried, and failures and unrelated responses cannot replace saved data', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response('server draft', { status: 409 }))
  const conflict = await proxyProgress(write())
  assert.equal(conflict.status, 409)
  assert.equal(await conflict.text(), '')
  assert.equal(upstream.mock.callCount(), 1)
  for (const status of [401, 403, 404, 429, 500]) {
    upstream.mock.mockImplementation(async () => new Response('private data', { status }))
    const result = await proxyProgress(write())
    assert.equal(result.status, status === 500 ? 503 : status)
    assert.equal(await result.text(), '')
  }
  upstream.mock.mockImplementation(async () => Response.json({ ...item, slug: 'other' }))
  assert.equal((await proxyProgress(write())).status, 503)
  upstream.mock.mockImplementation(async () => Response.json({ accountId, items: [], counts: [{ ...count, attempted: 0 }], activity: [] }))
  assert.equal((await proxyProgress(request('progress'))).status, 503)
  upstream.mock.mockImplementation(async () => Response.json({ ...entry, id: accountId, source: draft }))
  assert.equal((await proxyProgress(request('history/' + id))).status, 503)
})

test('a session switch never posts drafts across guest or account boundaries', async t => {
  let signedIn: string | null = accountId
  const sent: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === '/api/session') return Response.json({ csrfToken: 'current', user: signedIn && { id: signedIn } })
    assert.equal(url, '/api/submissions')
    const headers = new Headers(init.headers)
    sent.push(headers.get('X-Progress-Owner')!)
    assert.equal(headers.get('X-CSRF-TOKEN'), 'current')
    return Response.json(queued, { status: 202 })
  })
  const send = (owner: string) => enqueue(slug, draft, new AbortController().signal, owner)
  await assert.rejects(send('guest'), { status: 403 })
  await assert.rejects(send(id), { status: 403 })
  await send(accountId)
  signedIn = null
  await assert.rejects(send(accountId), { status: 403 })
  await send('guest')
  assert.deepEqual(sent, [accountId, 'guest'])
})

test('submission proxy validates and forwards the expected owner for the backend session check', async t => {
  const sent: string[] = []
  t.mock.method(globalThis, 'fetch', async (_url: URL, init: RequestInit) => {
    sent.push(new Headers(init.headers).get('X-Progress-Owner')!)
    return new Response(null, { status: 403 })
  })
  for (const owner of ['invalid', accountId, 'guest']) {
    const input = request('submissions', 'POST', { slug, source: draft })
    input.headers.set('X-Progress-Owner', owner)
    assert.equal((await proxySubmission(input)).status, owner === 'invalid' ? 400 : 403)
  }
  assert.deepEqual(sent, [accountId, 'guest'])
})
