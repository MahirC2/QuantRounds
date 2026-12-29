import { maxSourceBytes, pending, problemSlug, submissionId, submissionView, type Submission } from './submissions'

export type HistoryItem = Submission & { createdAt: string; hasSource: boolean }
export type HistoryPage = { items: HistoryItem[]; nextCursor: string | null }
export type HistoryDetail = HistoryItem & { source: string | null }

export function hasNewVerdict(previous: HistoryPage | undefined, current: HistoryPage) {
  return previous?.items.some(item => pending(item)
    && current.items.some(next => next.id === item.id && !pending(next))) ?? false
}

// The list is metadata only. The requested detail may also include the author's
// original source, never the grading harness, diagnostics or private examples.
function historyItem(payload: unknown): HistoryItem | undefined {
  const item = submissionView(payload)
  if (!item) return
  const { createdAt, hasSource } = payload as HistoryItem
  if (typeof createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(createdAt)
    || !Number.isFinite(Date.parse(createdAt)) || typeof hasSource !== 'boolean') return
  return { ...item, createdAt, hasSource }
}

export function historyPage(payload: unknown, slug?: string): HistoryPage | undefined {
  if (!payload || typeof payload !== 'object') return
  const { items, nextCursor } = payload as HistoryPage
  if (!Array.isArray(items) || items.length > 20) return
  const entries: HistoryItem[] = []
  for (const value of items) {
    const item = historyItem(value)
    if (!item || (slug && item.slug !== slug) || entries.some(row => row.id === item.id)) return
    entries.push(item)
  }
  if (nextCursor !== null && (typeof nextCursor !== 'string' || nextCursor !== entries.at(-1)?.id)) return
  return { items: entries, nextCursor }
}

export function historyDetail(payload: unknown, id: string): HistoryDetail | undefined {
  const item = historyItem(payload)
  if (!item || item.id !== id) return
  const { source } = payload as HistoryDetail
  if (item.hasSource) {
    if (typeof source !== 'string' || !source.trim() || new TextEncoder().encode(source).length > maxSourceBytes) return
  } else if (source !== null) return
  return { ...item, source }
}

export class HistoryError extends Error {
  constructor(readonly status: number) {
    super('Could not load submission history')
  }
}

async function request(suffix: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch('/api/history' + suffix, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  })
  if (!response.ok) throw new HistoryError(response.status)
  return response.json()
}

export async function fetchHistoryPage(slug: string, before: string | null, signal: AbortSignal) {
  if ((slug && !problemSlug.test(slug)) || (before !== null && !submissionId.test(before))) {
    throw new HistoryError(400)
  }
  const params = new URLSearchParams()
  if (slug) params.set('slug', slug)
  if (before) params.set('before', before)
  const page = historyPage(await request(params.size ? '?' + params : '', signal), slug)
  if (!page) throw new HistoryError(503)
  return page
}

export async function fetchHistoryDetail(id: string, signal: AbortSignal) {
  if (!submissionId.test(id)) throw new HistoryError(404)
  const detail = historyDetail(await request('/' + id, signal), id)
  if (!detail) throw new HistoryError(503)
  return detail
}
