// Keep credentials and OAuth exchanges in Spring. The browser talks only to
// this origin, so it needs neither a second cookie domain nor credentialed CORS.
const authorizations = new Map([
  ['/oauth2/authorization/github', 'https://github.com/login/oauth/authorize'],
  ['/oauth2/authorization/google', 'https://accounts.google.com/o/oauth2/v2/auth'],
])
const callbacks = new Set(['/login/oauth2/code/google', '/login/oauth2/code/github'])

export async function proxyAuth(request: Request) {
  const { pathname, searchParams } = new URL(request.url)
  const authorize = authorizations.get(pathname)
  const callback = callbacks.has(pathname)
  const logout = pathname === '/api/logout'
  if (!authorize && !callback && !logout && pathname !== '/api/session' && pathname !== '/api/me') {
    return new Response(null, { status: 404 })
  }
  if (request.method !== (logout ? 'POST' : 'GET')) return new Response(null, { status: 405 })

  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  })
  function redirect(location: string) {
    headers.set('Location', location)
    return new Response(null, { status: 303, headers })
  }

  try {
    const upstream = new URL(pathname, process.env.BACKEND_URL || 'http://127.0.0.1:8080')
    if (callback) {
      for (const key of ['code', 'state', 'error', 'iss']) {
        const value = searchParams.get(key)
        if (value) upstream.searchParams.set(key, value)
      }
    }
    const outgoing = new Headers()
    const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)(QRSESSION=[a-zA-Z0-9._-]+)(?=;|$)/)
    if (cookie) outgoing.set('Cookie', cookie[1])
    const csrf = request.headers.get('X-CSRF-TOKEN')
    if (logout && csrf) outgoing.set('X-CSRF-TOKEN', csrf)

    const response = await fetch(upstream, {
      method: request.method, headers: outgoing, cache: 'no-store',
      redirect: 'manual', signal: AbortSignal.timeout(callback ? 20_000 : 5_000),
    })
    for (const value of response.headers.getSetCookie()) {
      if (value.startsWith('QRSESSION=')) headers.append('Set-Cookie', value)
    }

    if (authorize || callback) {
      const location = response.headers.get('Location')
      if (location && [302, 303].includes(response.status)) {
        if (callback && location === '/') return redirect('/')
        if (authorize && location.startsWith(authorize + '?')) return redirect(location)
      }
      return redirect('/?auth=error')
    }
    if (logout && response.status === 204) return new Response(null, { status: 204, headers })
    if (!logout && response.status === 200 && response.headers.get('content-type')?.includes('application/json')) {
      return Response.json(await response.json(), { headers })
    }
    if (response.status === 401 || response.status === 403) {
      const error = response.status === 401 ? 'Unauthorized' : 'Forbidden'
      return Response.json({ error }, { status: response.status, headers })
    }
  } catch {
    // Never expose backend addresses, callback parameters or upstream errors.
  }
  if (authorize || callback) return redirect('/?auth=error')
  return Response.json({ error: 'Accounts unavailable' }, { status: 503, headers })
}
