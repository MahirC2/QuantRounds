import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { proxySubmission } from '../src/lib/submission-proxy'
import { enqueue, pollSubmission } from '../src/lib/submit-client'
import { submissionView, type Submission } from '../src/lib/submissions'

const path = '/api/submissions'
const id = '12345678-abcd-4321-9def-0123456789ab'
const slug = 'market-data-gap'
const code = { slug, source: 'long long firstGap() { return 1; }' }
const queued: Submission = { id, slug, status: 'QUEUED', passed: 0, total: 12 }

function request(method: string, suffix = '', body?: string) {
  return new Request('http://localhost:3000' + path + suffix, {
    method, body, headers: {
      Cookie: 'unrelated=test; QRSESSION=session1; more=unused',
      Authorization: 'private', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': 'test',
    },
  })
}

test('only the exact submission routes, methods and bounded JSON input can reach the API', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response())
  const invalid = [
    [request('GET'), 405], [request('GET', '/other'), 404],
    [request('POST', '/' + id), 405], [request('GET', '/' + id + '/source'), 404],
    [request('POST', '', '{'), 400], [request('POST', '', JSON.stringify({ slug, source: '  ' })), 400],
    [request('POST', '', JSON.stringify({ ...code, slug: 'a/b' })), 400],
    [request('POST', '', JSON.stringify({ slug, source: 'Ω'.repeat(17_000) })), 413],
    [request('POST', '', ' '.repeat(128 * 1024 + 1)), 413],
  ] as const
  for (const [input, status] of invalid) assert.equal((await proxySubmission(input)).status, status)
  const missing = request('POST', '', JSON.stringify(code))
  missing.headers.delete('X-CSRF-TOKEN')
  assert.equal((await proxySubmission(missing)).status, 403)
  assert.equal(fetch.mock.callCount(), 0)
})

test('proxy forwards the session, code and CSRF but never exposes upstream details or redirects', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(url.search, '')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    const create = options.method === 'POST'
    assert.equal(url.pathname, create ? path : path + '/' + id)
    assert.deepEqual(Object.fromEntries(new Headers(options.headers)), create
      ? { cookie: 'QRSESSION=session1', 'content-type': 'application/json', 'x-csrf-token': 'test' }
      : { cookie: 'QRSESSION=session1' })
    assert.equal(options.body, create ? JSON.stringify(code) : undefined)
    return Response.json({ ...queued, hidden: 'private', source: 'secret', compiler: 'error' },
      { status: create ? 202 : 200, headers: { 'Set-Cookie': 'other=hidden' } })
  })
  const submit = () => proxySubmission(request('POST', '?unexpected=1', JSON.stringify({ ...code, userId: 'other' })))
  const post = await submit()
  assert.equal(post.status, 202)
  assert.equal(post.headers.get('Set-Cookie'), null)
  assert.match(post.headers.get('Cache-Control')!, /no-store/)
  assert.deepEqual(await post.json(), queued)
  const read = await proxySubmission(request('GET', '/' + id + '?unused=true'))
  assert.deepEqual(await read.json(), queued)
  for (const status of [400, 401, 403, 404, 413, 429, 500, 503]) {
    fetch.mock.mockImplementation(async () => new Response('internal detail', { status }))
    const error = await submit()
    assert.equal(error.status, status === 500 ? 503 : status)
    assert.equal(await error.text(), '')
  }
  fetch.mock.mockImplementation(async () => Response.json({ ...queued, slug: 'different' }, { status: 202 }))
  assert.equal((await submit()).status, 503)
})

test('only a valid new CSRF session can enqueue and failed creates are never retried', async t => {
  const requests: string[] = []
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    requests.push(url)
    if (url === '/api/session') return Response.json({ csrfToken: 'fresh' })
    assert.equal(options.method, 'POST')
    assert.equal(new Headers(options.headers).get('X-CSRF-TOKEN'), 'fresh')
    assert.equal(options.body, JSON.stringify(code))
    return new Response(null, { status: 429 })
  })
  const start = () => enqueue(slug, code.source, new AbortController().signal)
  await assert.rejects(start, { status: 429 })
  assert.deepEqual(requests, ['/api/session', path])
  fetch.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(start, { status: 403 })
  assert.equal(fetch.mock.callCount(), 3)
})

test('polling follows only the given ID and stops at a terminal verdict', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const replies = [queued, { ...queued, status: 'RUNNING' }, { ...queued, status: 'ACCEPTED', passed: 12 }]
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, path + '/' + id)
    assert.equal(options.method ?? 'GET', 'GET')
    return Response.json(replies.shift())
  })
  const results: string[] = []
  const task = pollSubmission(slug, id, new AbortController().signal, view => results.push(view.status))
  for (let i = 0; i < 2; i++) {
    await setImmediate()
    t.mock.timers.tick(1000)
  }
  await task
  t.mock.timers.tick(10_000)
  assert.equal(fetch.mock.callCount(), 3)
  assert.deepEqual(results, ['QUEUED', 'RUNNING', 'ACCEPTED'])
})

test('stale IDs, unrelated or malformed results and aborted polls cannot update a challenge', async t => {
  assert.equal(submissionView({ ...queued, status: 'INVALID' }), undefined)
  assert.equal(submissionView({ ...queued, status: 'ACCEPTED' }), undefined)
  assert.equal(submissionView({ ...queued, passed: 100 }), undefined)
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ ...queued, slug: 'wrong' }))
  const controller = new AbortController()
  const run = (id: string) => pollSubmission(slug, id, controller.signal, () => assert.fail('unexpected update'))
  await assert.rejects(run('../session'), { status: 404 })
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(run(id), { status: 503 })
  fetch.mock.mockImplementation(async () => Response.json(queued))
  const task = run(id)
  controller.abort()
  await assert.rejects(task, { name: 'AbortError' })
})
