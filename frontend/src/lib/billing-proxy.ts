import { billingState, stripeRedirect } from './billing'
import { privateHeaders, reject } from './submission-proxy'
import { submissionId } from './submissions'

async function webhookBody(request: Request) {
  // Stripe signs the original bytes. Do not parse and re-serialize the JSON.
  const limit = 256 * 1024
  if (Number(request.headers.get('content-length')) > limit) return reject(413)
  const reader = request.body?.getReader()
  if (!reader) return reject(400)
  const body = new Uint8Array(limit)
  let size = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.byteLength > limit) {
        void reader.cancel().catch(() => {})
        return reject(413)
      }
      body.set(value, size)
      size += value.byteLength
    }
    return body.slice(0, size)
  } catch {
    return reject(400)
  } finally {
    reader.releaseLock()
  }
}

export async function proxyBilling(request: Request) {
  const base = '/api/billing'
  const path = new URL(request.url).pathname
  const action = path === base ? 'status' : path.startsWith(base + '/') ? path.slice(base.length + 1) : ''
  const webhook = action === 'webhook'
  const read = action === 'status' && path === base
  if (!read && !webhook && action !== 'checkout' && action !== 'portal') return reject(404)
  if (request.method !== (read ? 'GET' : 'POST')) return reject(405)
  const headers = new Headers()
  let body: Uint8Array<ArrayBuffer> | undefined
  if (webhook) {
    const signature = request.headers.get('Stripe-Signature')
    if (!signature || signature.length > 4096) return reject(400)
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reject(415)
    const raw = await webhookBody(request)
    if (raw instanceof Response) return raw
    body = raw
    headers.set('Content-Type', 'application/json')
    headers.set('Stripe-Signature', signature)
  } else {
    const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)(QRSESSION=[a-zA-Z0-9._-]+)(?=;|$)/)
    if (cookie) headers.set('Cookie', cookie[1])
    if (!read) {
      const csrf = request.headers.get('X-CSRF-TOKEN')
      const owner = request.headers.get('X-Progress-Owner')
      if (!cookie) return reject(401)
      if (!csrf || !owner || !submissionId.test(owner)) return reject(403)
      headers.set('X-CSRF-TOKEN', csrf)
      headers.set('X-Progress-Owner', owner)
    }
  }
  try {
    const upstream = new URL(path, process.env.BACKEND_URL || 'http://127.0.0.1:8080')
    const response = await fetch(upstream, {
      headers, body, method: request.method, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(webhook ? 25_000 : 35_000),
    })
    if (webhook && response.status === 204) return new Response(null, { status: 204, headers: privateHeaders })
    if ([400, 401, 403, 409, 413, 415].includes(response.status)) return reject(response.status)
    if (response.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) return reject(503)
    if (read) {
      const state = billingState(await response.json())
      return state ? Response.json(state, { headers: privateHeaders }) : reject(503)
    }
    if (action === 'checkout' || action === 'portal') {
      const url = stripeRedirect(await response.json(), action)
      if (url) return Response.json({ url }, { headers: privateHeaders })
    }
  } catch {
    // Return generic errors without upstream details or payment-session URLs.
  }
  return reject(503)
}
