// Run against a local stack with guest submissions enabled. The two guest
// sessions don't touch any signed-in user's history or bypass session quotas.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

const port = Number(process.argv[2] ?? 3000)
assert(Number.isInteger(port) && port > 0 && port <= 65535, 'Pass a local port number')
const origin = 'http://127.0.0.1:' + port
const directory = new URL('../frontend/content/problems/', import.meta.url)
const catalog = await Promise.all((await readdir(directory)).filter(name => name.endsWith('.json'))
  .map(async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'))))
const gap = catalog.find(item => item.slug === 'market-data-gap')
assert(gap)

async function call(path, options = {}) {
  const response = await fetch(origin + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) })
  assert(response.ok, 'QuantRounds returned HTTP ' + response.status + ' for ' + path)
  return response
}

async function guest() {
  const session = await call('/api/session')
  const cookie = session.headers.getSetCookie().find(item => item.startsWith('QRSESSION='))?.split(';')[0]
  const { csrfToken, user } = await session.json()
  assert(cookie && csrfToken && !user, 'Could not start a guest session')
  return async function submit(problem, source, expected) {
    const response = await call('/api/submissions', {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'X-Progress-Owner': 'guest' },
      body: JSON.stringify({ slug: problem.slug, source }),
    })
    let job = await response.json()
    const deadline = Date.now() + 100_000
    while (['QUEUED', 'RUNNING'].includes(job.status)) {
      assert(Date.now() < deadline, 'Timed out waiting for ' + problem.slug)
      await delay(700)
      job = await (await call('/api/submissions/' + job.id, { headers: { cookie } })).json()
    }
    console.log(problem.slug, job.status, job.passed + '/' + job.total, job.timeMs ?? '-', 'ms', job.memoryKiB ?? '-', 'KiB')
    assert.equal(job.status, expected)
    assert.equal(job.total, problem.slug === 'order-book-performance' ? 13 : 12)
    if (expected === 'ACCEPTED') {
      assert.equal(job.passed, job.total)
      assert(Number.isFinite(job.timeMs) && Number.isInteger(job.memoryKiB), 'Missing Judge0 measurements')
      if (problem.slug === 'order-book-performance') {
        assert.equal(job.benchmark?.workload, 'order-book-v1')
        for (const trials of [job.benchmark.baseline, job.benchmark.candidate]) {
          assert.equal(trials.length, 3)
          assert(trials.every(({ updatesPerSecond, p99Ns }) => updatesPerSecond > 0 && p99Ns >= 0))
        }
      }
    }
  }
}

const native = `#include <bit>
#if !defined(__linux__) || !defined(__x86_64__) || defined(__wasm__) || __cplusplus < 202002L
#error This test requires native C++20 on Linux x86-64
#endif
static_assert(std::popcount(7u) == 3);
`
const clients = await Promise.all([guest(), guest()])
await Promise.all([
  clients[0](gap, gap.starter, 'WRONG_ANSWER'),
  clients[1](gap, native + gap.reference, 'ACCEPTED'),
])
await clients[0](gap, '#error intentional compile failure', 'COMPILATION_ERROR')
const selected = process.argv.slice(3).filter(arg => arg !== '--all')
if (process.argv.includes('--all') || selected.length) {
  // Respect the per-owner limit of ten submissions per minute.
  const pending = catalog.filter(problem => problem !== gap && (!selected.length || selected.includes(problem.slug)))
  if (selected.length) assert.equal(pending.length, selected.length, 'Unknown or repeated problem slug')
  for (let i = 0; i < pending.length; i += 2) {
    if (i === 16) await delay(60_000)
    await Promise.all(pending.slice(i, i + 2).map((problem, n) =>
      clients[n](problem, native + problem.reference, 'ACCEPTED')))
  }
}
