import assert from 'node:assert/strict'
import test from 'node:test'
import { GET } from '../src/app/api/health/route'

test('the health probe only exposes the public API status', async t => {
  const backend = process.env.BACKEND_URL
  process.env.BACKEND_URL = 'http://api:8080'
  t.after(() => {
    if (backend) process.env.BACKEND_URL = backend
    else delete process.env.BACKEND_URL
  })

  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ service: 'quantrounds-api', status: 'UP', internal: 'private' }))
  const response = await GET()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(String(fetch.mock.calls[0].arguments[0]), 'http://api:8080/api/health')
  assert.deepEqual(await response.json(), { service: 'quantrounds-api', status: 'UP' })

  for (const unavailable of [
    async () => new Response('internal failure', { status: 500 }),
    async () => Response.json({ service: 'other', status: 'UP' }),
    async () => { throw new Error('private connection detail') },
  ]) {
    fetch.mock.mockImplementation(unavailable)
    const failure = await GET()
    assert.equal(failure.status, 503)
    assert.deepEqual(await failure.json(), { service: 'quantrounds-api', status: 'UNAVAILABLE' })
  }
})
