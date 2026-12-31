import { maxSourceBytes, problemSlug, submissionId } from './submissions'

export type ProgressItem = {
  slug: string
  draft: string | null
  bookmarked: boolean
  practiced: boolean
  revision: number
  updatedAt: string
}

export type ProgressCount = {
  slug: string
  attempted: number
  accepted: number
  lastSubmittedAt: string
  firstAcceptedAt?: string
}

export type ActivityDay = { date: string; count: number }

export type TradingResult = { id: string; firstCorrectAt: string | null }

export type ProgressPayload = {
  accountId: string
  items: ProgressItem[]
  counts: ProgressCount[]
  activity: ActivityDay[]
  trading?: TradingResult[]
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function slugValue(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 128 && problemSlug.test(value)
}

export function draftFits(value: string) {
  return new TextEncoder().encode(value).length <= maxSourceBytes
}

// Project only public account fields at the server boundary and before applying
// a remote snapshot. Never treat a malformed payload as an empty account.
export function progressItem(value: unknown): ProgressItem | undefined {
  if (!value || typeof value !== 'object') return
  const { slug, draft, bookmarked, practiced, revision, updatedAt } = value as ProgressItem
  if (!slugValue(slug) || !Number.isSafeInteger(revision) || revision < 1 || !timestamp(updatedAt)) return
  if (draft !== null && (typeof draft !== 'string' || !draftFits(draft))) return
  if (typeof bookmarked !== 'boolean' || typeof practiced !== 'boolean') return
  return { slug, draft, bookmarked, practiced, revision, updatedAt }
}

export function progressPayload(value: unknown): ProgressPayload | undefined {
  if (!value || typeof value !== 'object') return
  const raw = value as ProgressPayload
  if (typeof raw.accountId !== 'string' || !submissionId.test(raw.accountId)) return
  if (!Array.isArray(raw.items) || !Array.isArray(raw.counts) || !Array.isArray(raw.activity)) return
  const items: ProgressItem[] = []
  const counts: ProgressCount[] = []
  const activity: ActivityDay[] = []
  for (const row of raw.items) {
    const item = progressItem(row)
    if (!item) return
    items.push(item)
  }
  for (const row of raw.counts) {
    if (!row || !slugValue(row.slug) || !timestamp(row.lastSubmittedAt)) return
    const { slug, attempted, accepted, lastSubmittedAt, firstAcceptedAt } = row
    if (!Number.isSafeInteger(attempted) || !Number.isSafeInteger(accepted) || accepted < 0 || attempted < accepted) return
    const count: ProgressCount = { slug, attempted, accepted, lastSubmittedAt }
    if (accepted > 0 && timestamp(firstAcceptedAt)) count.firstAcceptedAt = firstAcceptedAt
    counts.push(count)
  }
  for (const row of raw.activity) {
    if (!row || !timestamp(row.date) || !/^\d{4}-\d\d-\d\d$/.test(row.date)) return
    if (!Number.isSafeInteger(row.count) || row.count < 1) return
    activity.push({ date: row.date, count: row.count })
  }
  const payload: ProgressPayload = { accountId: raw.accountId, items, counts, activity }
  if (raw.trading !== undefined) {
    if (!Array.isArray(raw.trading)) return
    const trading: TradingResult[] = []
    for (const row of raw.trading) {
      if (!row || !slugValue(row.id) || (row.firstCorrectAt !== null && !timestamp(row.firstCorrectAt))) return
      trading.push({ id: row.id, firstCorrectAt: row.firstCorrectAt })
    }
    payload.trading = trading
  }
  return payload
}
