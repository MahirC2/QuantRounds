import assert from 'node:assert/strict'
import test from 'node:test'
import { proxyAuth } from '../src/lib/auth-proxy'

function request(path: string, method = 'GET') {
  return new Request('http://localhost:3000' + path, {
    method, headers: {
      Cookie: 'unrelated=private; QRSESSION=session1; other=data',
      'X-CSRF-TOKEN': 'test-csrf', Authorization: 'not-for-the-api',
    },
  })
}

test('only the known auth endpoints and methods reach Spring', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response())
  assert.equal((await proxyAuth(request('/oauth2/authorization/other'))).status, 404)
  assert.equal((await proxyAuth(request('/login/oauth2/code/other'))).status, 404)
  assert.equal((await proxyAuth(request('/api/logout'))).status, 405)
  assert.equal((await proxyAuth(request('/api/me', 'POST'))).status, 405)
  assert.equal(fetch.mock.callCount(), 0)
})

test('only the app session cookie and CSRF header cross the boundary on logout', async t => {
  const clear = 'QRSESSION=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(url.pathname, '/api/logout')
    assert.equal(url.search, '')
    assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'manual')
    assert.deepEqual(Object.fromEntries(new Headers(options.headers)), {
      cookie: 'QRSESSION=session1', 'x-csrf-token': 'test-csrf',
    })
    const headers = new Headers()
    headers.append('Set-Cookie', clear)
    headers.append('Set-Cookie', 'other=value')
    return new Response(null, { status: 204, headers })
  })
  const result = await proxyAuth(request('/api/logout?unexpected=1', 'POST'))
  assert.equal(result.status, 204)
  assert.deepEqual(result.headers.getSetCookie(), [clear])
  assert.match(result.headers.get('Cache-Control')!, /no-store/)
})

test('a session response is private and preserves the HTTP-only cookie', async t => {
  const cookie = 'QRSESSION=session2; Path=/; HttpOnly; SameSite=Lax'
  const payload = { user: null, providers: ['github'], csrfToken: 'guest' }
  t.mock.method(globalThis, 'fetch', async () => Response.json(payload, { headers: { 'Set-Cookie': cookie } }))
  const result = await proxyAuth(request('/api/session'))
  assert.deepEqual(result.headers.getSetCookie(), [cookie])
  assert.match(result.headers.get('Cache-Control')!, /no-store/)
  assert.deepEqual(await result.json(), payload)
})

test('authorize forwards the provider redirect without following it', async t => {
  let location = 'https://github.com/login/oauth/authorize?state=example'
  t.mock.method(globalThis, 'fetch', async (_url: URL, options: RequestInit) => {
    assert.equal(options.redirect, 'manual')
    return new Response(null, { status: 302, headers: { location } })
  })
  const start = () => proxyAuth(request('/oauth2/authorization/github'))
  assert.equal((await start()).headers.get('Location'), location)
  location = 'https://other.invalid/login/oauth/authorize?state=example'
  assert.equal((await start()).headers.get('Location'), '/?auth=error')
})

test('a callback only forwards OAuth parameters and only redirects locally', async t => {
  t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(url.pathname, '/login/oauth2/code/google')
    assert.equal(url.search, '?code=abc&state=xyz')
    assert.equal(new Headers(options.headers).get('cookie'), 'QRSESSION=session1')
    return new Response(null, { status: 302, headers: { location: '/' } })
  })
  const result = await proxyAuth(request('/login/oauth2/code/google?state=xyz&code=abc&next=elsewhere'))
  assert.equal(result.status, 303)
  assert.equal(result.headers.get('Location'), '/')
  assert.equal(result.headers.get('Referrer-Policy'), 'no-referrer')
})

test('unauthenticated, rejected and unavailable responses omit private details', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('private', { status: 401 }))
  const anonymous = await proxyAuth(request('/api/me'))
  assert.equal(anonymous.status, 401)
  assert.doesNotMatch(await anonymous.text(), /private/)
  fetch.mock.mockImplementation(async () => new Response('private', { status: 403 }))
  const denied = await proxyAuth(request('/api/logout', 'POST'))
  assert.equal(denied.status, 403)
  assert.deepEqual(await denied.json(), { error: 'Forbidden' })
  fetch.mock.mockImplementation(async () => { throw new Error('private') })
  assert.equal((await proxyAuth(request('/api/session'))).status, 503)
  assert.equal((await proxyAuth(request('/login/oauth2/code/google'))).headers.get('Location'), '/?auth=error')
})
