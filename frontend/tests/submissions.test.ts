import { bestPairedLatency } from '../src/lib/performance-lab'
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

test('status requests expose only optional bounded execution metrics alongside the verdict', async t => {
  const verdict = { ...queued, status: 'ACCEPTED', passed: 12 }
  const measured = { ...verdict, timeMs: 1.125, memoryKiB: 2345 }
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    ...measured, time: 123, memory: 1, stdout: 'private', stderr: 'private', token: 'private',
  }))
  const result = await proxySubmission(request('GET', '/' + id))
  assert.equal(result.status, 200)
  assert.deepEqual(await result.json(), measured)
  assert.deepEqual(submissionView({ ...verdict, timeMs: 0, memoryKiB: 0 }), { ...verdict, timeMs: 0, memoryKiB: 0 })
  assert.deepEqual(submissionView({ ...verdict, timeMs: null, memoryKiB: null }), verdict)
  assert.deepEqual(submissionView({ ...verdict, timeMs: 0.001, memoryKiB: -1 }), { ...verdict, timeMs: 0.001 })
  assert.deepEqual(submissionView({ ...verdict, timeMs: -1, memoryKiB: 16 }), { ...verdict, memoryKiB: 16 })
  for (const invalid of [
    { timeMs: '10', memoryKiB: '20' }, { timeMs: Infinity, memoryKiB: NaN },
    { timeMs: 60_001, memoryKiB: 1_048_577 }, { timeMs: 1.1234, memoryKiB: 0.1 },
  ]) assert.deepEqual(submissionView({ ...verdict, ...invalid }), verdict)
  for (const status of ['QUEUED', 'RUNNING', 'GRADER_ERROR', 'COMPILATION_ERROR']) {
    const entry = { ...queued, status }
    assert.deepEqual(submissionView({ ...entry, timeMs: 1, memoryKiB: 2 }), entry)
  }
})

test('benchmark samples are projected only for accepted order-book runs', () => {
  const run = { ...queued, slug: 'order-book-performance', status: 'ACCEPTED', passed: 13, total: 13 }
  const sample = { updatesPerSecond: 9_800_000, p99Ns: 105 }
  const baseline = [sample, sample, sample]
  const candidate = [{ updatesPerSecond: 1_600_000_000, p99Ns: 18 }, sample, sample]
  const benchmark = { workload: 'order-book-v1', baseline, candidate }
  assert.deepEqual(submissionView({ ...run, benchmark: { ...benchmark, candidate: candidate.map(value => ({ ...value, raw: 'private' })) } }), {
    ...run, benchmark,
  })
  assert.deepEqual(submissionView({ ...run, benchmark: { ...benchmark, baseline: baseline.slice(1) } }), run)
  assert.deepEqual(submissionView({ ...run, benchmark: { ...benchmark, baseline: [{ ...sample, updatesPerSecond: 0 }, sample, sample] } }), run)
  assert.deepEqual(submissionView({ ...run, benchmark: { ...benchmark, workload: 'unknown' } }), run)
  const incorrect = { ...run, status: 'WRONG_ANSWER', passed: 12 }
  assert.deepEqual(submissionView({ ...incorrect, benchmark }), incorrect)
  assert.deepEqual(submissionView({ ...run, slug, benchmark }), { ...run, slug })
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

test('personal best uses the paired baseline and ignores unrankable and invalid records', () => {
  const previous = { baselineNs: 160, candidateNs: 80 }
  const newRun = { baselineNs: 500, candidateNs: 200 }
  assert.deepEqual(bestPairedLatency(JSON.stringify(previous), newRun), newRun)
  assert.deepEqual(bestPairedLatency(JSON.stringify(newRun), previous), newRun)
  assert.deepEqual(bestPairedLatency(JSON.stringify(newRun), { baselineNs: 0, candidateNs: 0 }), newRun)
  assert.equal(bestPairedLatency('invalid', { baselineNs: 0, candidateNs: 0 }), undefined)
  assert.deepEqual(bestPairedLatency('{"baselineNs":10,"candidateNs":-1}', previous), previous)
})

test('the submission response keeps a valid finish time for accepted work', () => {
  const verdict = { ...queued, status: 'ACCEPTED', passed: queued.total }
  const finishedAt = '2026-03-01T00:00:00Z'
  assert.equal(submissionView({ ...verdict, finishedAt })?.finishedAt, finishedAt)
  assert.equal(submissionView({ ...verdict, finishedAt: 'invalid' })?.finishedAt, undefined)
  assert.equal(submissionView({ ...verdict, status: 'WRONG_ANSWER', finishedAt })?.finishedAt, undefined)
})
