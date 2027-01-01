import { maxSourceBytes, problemSlug, submissionId, submissionView } from './submissions'

const maxRequestBytes = 128 * 1024
export const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export function reject(status: number) {
  return new Response(null, { status, headers: privateHeaders })
}

// Bound streamed bodies too. Content-Length is optional for a POST.
export async function readJsonBody(request: Request, limit = maxRequestBytes): Promise<Record<string, unknown> | Response> {
  if (Number(request.headers.get('Content-Length')) > limit) return reject(413)
  const reader = request.body?.getReader()
  if (!reader) return reject(400)
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    let size = 0
    let body = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        void reader.cancel().catch(() => {})
        return reject(413)
      }
      body += decoder.decode(value, { stream: true })
    }
    const data = JSON.parse(body + decoder.decode())
    return data && typeof data === 'object' && !Array.isArray(data) ? data : reject(400)
  } catch {
    return reject(400)
  } finally {
    reader.releaseLock()
  }
}

export async function proxySubmission(request: Request) {
  const base = '/api/submissions'
  const { pathname } = new URL(request.url)
  const create = pathname === base
  const id = pathname.slice(base.length + 1)
  if (!create && (!pathname.startsWith(base + '/') || !submissionId.test(id))) return reject(404)
  if (request.method !== (create ? 'POST' : 'GET')) return reject(405)

  const outgoing = new Headers()
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)(QRSESSION=[a-zA-Z0-9._-]+)(?=;|$)/)
  if (cookie) outgoing.set('Cookie', cookie[1])
  let submission: { slug: string; source: string } | undefined
  if (create) {
    const csrf = request.headers.get('X-CSRF-TOKEN')
    if (!csrf) return reject(403)
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reject(400)
    const payload = await readJsonBody(request)
    if (payload instanceof Response) return payload
    const { slug, source } = payload
    if (typeof slug !== 'string' || !problemSlug.test(slug) || typeof source !== 'string' || !source.trim()) return reject(400)
    if (new TextEncoder().encode(source).length > maxSourceBytes) return reject(413)
    submission = { slug, source }
    const owner = request.headers.get('X-Progress-Owner')
    if (owner) {
      if (owner !== 'guest' && !submissionId.test(owner)) return reject(400)
      outgoing.set('X-Progress-Owner', owner)
    }
    outgoing.set('X-CSRF-TOKEN', csrf)
    outgoing.set('Content-Type', 'application/json')
  }

  try {
    const upstream = new URL(create ? base : base + '/' + id, process.env.BACKEND_URL || 'http://127.0.0.1:8080')
    const response = await fetch(upstream, {
      method: request.method, headers: outgoing, body: JSON.stringify(submission),
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000),
    })
    if ([400, 401, 402, 403, 404, 413, 429].includes(response.status)) return reject(response.status)
    if (response.status !== (create ? 202 : 200) || !response.headers.get('content-type')?.includes('application/json')) return reject(503)
    const view = submissionView(await response.json())
    if (!view || (submission ? view.slug !== submission.slug : view.id !== id)) return reject(503)
    return Response.json(view, { status: response.status, headers: privateHeaders })
  } catch {
    return reject(503)
  }
}
