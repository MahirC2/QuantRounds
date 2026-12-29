import { historyDetail, historyPage } from './history'
import { progressItem, progressPayload } from './progress-data'
import { maxSourceBytes, problemSlug, submissionId } from './submissions'
import { privateHeaders, readJsonBody, reject } from './submission-proxy'

async function patchBody(request: Request) {
  if (!request.headers.get('X-CSRF-TOKEN')) return reject(403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return reject(400)
  const body = await readJsonBody(request)
  if (body instanceof Response) return body
  const { accountId, revision, draft, bookmarked, practiced } = body
  if (typeof accountId !== 'string' || !submissionId.test(accountId)
    || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0
    || (draft === undefined && bookmarked === undefined && practiced === undefined)
    || (draft !== undefined && draft !== null && typeof draft !== 'string')
    || (bookmarked !== undefined && typeof bookmarked !== 'boolean')
    || (practiced !== undefined && typeof practiced !== 'boolean')) return reject(400)
  if (typeof draft === 'string' && new TextEncoder().encode(draft).length > maxSourceBytes) return reject(413)
  return JSON.stringify({ accountId, revision, draft, bookmarked, practiced })
}

// These endpoints are private. Only pass through the session cookie, fields
// the UI uses and, for writes, the matching CSRF header.
export async function proxyProgress(request: Request) {
  const { pathname, searchParams } = new URL(request.url)
  const path = pathname.match(/^\/api\/(progress|history)(?:\/([^/]+))?$/)
  if (!path) return reject(404)
  const [, resource, key] = path
  const history = resource === 'history'
  const write = !history && !!key
  if (key && !(history ? submissionId : problemSlug).test(key)) return reject(404)
  if (request.method !== (write ? 'PUT' : 'GET')) return reject(405)
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)(QRSESSION=[a-zA-Z0-9._-]+)(?=;|$)/)
  if (!cookie) return reject(401)
  const headers = new Headers({ Cookie: cookie[1] })
  const parameters = new URLSearchParams()
  let slug: string | undefined
  if (history && !key) {
    slug = searchParams.get('slug') ?? undefined
    const before = searchParams.get('before')
    if (slug !== undefined && !problemSlug.test(slug)) return reject(400)
    if (before !== null && !submissionId.test(before)) return reject(400)
    if (slug) parameters.set('slug', slug)
    if (before) parameters.set('before', before)
  }
  let body: string | undefined
  if (write) {
    const payload = await patchBody(request)
    if (payload instanceof Response) return payload
    body = payload
    headers.set('Content-Type', 'application/json')
    headers.set('X-CSRF-TOKEN', request.headers.get('X-CSRF-TOKEN')!)
  }

  try {
    const url = new URL(pathname, process.env.BACKEND_URL || 'http://127.0.0.1:8080')
    url.search = parameters.toString()
    const response = await fetch(url, {
      method: request.method, body, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    })
    if ([400, 401, 403, 404, 409, 413, 429].includes(response.status)) return reject(response.status)
    if (response.status !== 200 || !response.headers.get('content-type')?.includes('application/json')) return reject(503)
    const value = await response.json()
    if (write) {
      const item = progressItem(value)
      return item && item.slug === key ? Response.json(item, { headers: privateHeaders }) : reject(503)
    }
    const data = history ? key ? historyDetail(value, key) : historyPage(value, slug) : progressPayload(value)
    return data ? Response.json(data, { headers: privateHeaders }) : reject(503)
  } catch {
    return reject(503)
  }
}
