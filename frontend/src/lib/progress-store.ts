import { draftFits, progressItem, progressPayload, type ProgressItem, type ProgressPayload } from './progress-data'
import { problemSlug, submissionId } from './submissions'

type Session = {
  user: { id: string; displayName: string } | null
  providers: ('github' | 'google')[]
  csrfToken: string
}
type Patch = Partial<Pick<ProgressItem, 'draft' | 'bookmarked' | 'practiced'>>
type Failure = 'conflict' | 'error' | 'too-large'
export type SaveStatus = 'loading' | 'local' | 'saving' | 'saved' | Failure
type Row = {
  remote: ProgressItem
  edits: Patch
  failure?: Failure
  timer?: ReturnType<typeof setTimeout>
  inFlight?: Promise<void>
}

type Snapshot = Session & Omit<ProgressPayload, 'accountId'> & {
  ready: boolean
  sessionUnavailable: boolean
  error: boolean
  syncFailed: boolean
  status: Map<string, SaveStatus>
}

const empty: Snapshot = {
  ready: false, sessionUnavailable: false, error: false, syncFailed: false,
  user: null, providers: [], csrfToken: '', items: [], counts: [], activity: [], trading: [], status: new Map(),
}

function changed(row: Row) {
  return Object.keys(row.edits).length > 0
}

function reconcile(row: Row, next: ProgressItem, ownWrite = false) {
  if (next.revision < row.remote.revision) return
  // A remote change to a bookmark alone should never conflict with typing.
  // Only the draft requires explicit resolution when both versions changed.
  if (!ownWrite && row.edits.draft !== undefined && row.remote.draft !== next.draft
    && row.edits.draft !== next.draft) row.failure = 'conflict'
  row.remote = next
  for (const key of ['draft', 'bookmarked', 'practiced'] as const) {
    if (row.edits[key] === next[key]) delete row.edits[key]
  }
  if (!changed(row) || (row.failure === 'conflict' && row.edits.draft === undefined)) row.failure = undefined
}

class SessionChanged extends Error {}

async function loadSession(): Promise<Session> {
  const response = await fetch('/api/session', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error()
  const { user, providers, csrfToken }: Session = await response.json()
  if (typeof csrfToken !== 'string' || !csrfToken || !Array.isArray(providers)
    || !providers.every(name => name === 'github' || name === 'google')) throw new Error()
  if (user === null) return { user, providers, csrfToken }
  if (typeof user?.id !== 'string' || !submissionId.test(user.id) || typeof user.displayName !== 'string') throw new Error()
  return { user: { id: user.id, displayName: user.displayName }, providers, csrfToken }
}

async function loadProgress(id: string) {
  const response = await fetch('/api/progress', { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (response.status === 401 || response.status === 403) throw new SessionChanged()
  const data = response.ok && progressPayload(await response.json())
  if (!data) throw new Error('Progress unavailable')
  if (data.accountId !== id) throw new SessionChanged()
  return data
}

// One store per mounted browser app, never a server-wide account singleton.
// Local edits survive route changes but signed-in source stays out of localStorage.
export class ProgressStore {
  private state = empty
  private rows = new Map<string, Row>()
  private listeners = new Set<() => void>()
  private generation = 0

  snapshot = () => this.state
  initial = () => empty
  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => { this.listeners.delete(notify) }
  }

  private update(patch: Partial<Snapshot> = {}) {
    const status = new Map<string, SaveStatus>()
    const items: ProgressItem[] = []
    let syncFailed = false
    for (const [slug, row] of this.rows) {
      if (row.failure) syncFailed = true
      status.set(slug, row.failure ?? (changed(row) ? 'saving' : 'saved'))
      items.push({ ...row.remote, ...row.edits })
    }
    this.state = { ...this.state, ...patch, items, syncFailed, status }
    // Keep pending edits in memory during an outage, but only expose account
    // data again after a successful session and progress check for that owner.
    if (this.state.error) this.state = { ...this.state, items: [], counts: [], activity: [], trading: [], status: new Map() }
    for (const notify of this.listeners) notify()
  }

  private clear() {
    for (const row of this.rows.values()) clearTimeout(row.timer)
    this.rows.clear()
    this.state = empty
  }

  refresh = () => this.load(++this.generation, true)

  private async load(generation: number, retry: boolean): Promise<void> {
    let session: Session
    try {
      session = await loadSession()
    } catch {
      if (generation !== this.generation) return
      // A standalone frontend can always be used as a guest. Never silently
      // move a signed-in user's edits to guest storage on network failure.
      this.update({ ready: true, sessionUnavailable: true, error: !!this.state.user })
      return
    }
    if (generation !== this.generation) return
    if (session.user?.id !== this.state.user?.id) this.clear()
    if (!session.user) {
      this.update({ ...session, ready: true, sessionUnavailable: false, error: false })
      return
    }
    if (!this.state.ready) this.update({ ...session, ready: false })
    try {
      const payload = await loadProgress(session.user.id)
      if (generation !== this.generation) return
      for (const item of payload.items) {
        const row = this.rows.get(item.slug)
        if (!row) this.rows.set(item.slug, { remote: item, edits: {} })
        else if (!row.inFlight) reconcile(row, item)
      }
      this.update({ ...session, ready: true, sessionUnavailable: false, error: false,
        counts: payload.counts, activity: payload.activity, trading: payload.trading ?? [] })
      // A debounce timer may have fired while the session was unverified.
      for (const row of this.rows.values()) {
        if (!row.timer && !row.inFlight && changed(row) && !row.failure) void this.save(row)
      }
    } catch (reason) {
      if (generation !== this.generation) return
      // Login or logout in another tab can change the cookie between the two
      // GETs. Re-check once, without ever installing the mismatched payload.
      if (reason instanceof SessionChanged && retry) {
        this.update({ ready: false, error: true })
        return this.load(generation, false)
      }
      this.update({ ...session, ready: true, sessionUnavailable: false, error: true })
    }
  }

  edit(id: string, slug: string, patch: Patch) {
    if (!this.state.ready || this.state.error || this.state.user?.id !== id || !problemSlug.test(slug)) return
    const row: Row = this.rows.get(slug) ?? {
      remote: { slug, draft: null, bookmarked: false, practiced: false, revision: 0, updatedAt: '' }, edits: {},
    }
    this.rows.set(slug, row)
    Object.assign(row.edits, patch)
    clearTimeout(row.timer)
    if (row.failure !== 'conflict') row.failure = undefined
    if (!row.inFlight) reconcile(row, row.remote)
    if (row.edits.draft && !draftFits(row.edits.draft) && !row.failure) row.failure = 'too-large'
    if (!row.failure && changed(row)) {
      row.timer = setTimeout(() => void this.save(row), patch.draft === undefined ? 0 : 550)
    }
    this.update()
  }

  private async save(row: Row) {
    clearTimeout(row.timer)
    row.timer = undefined
    if (row.inFlight) return row.inFlight
    const id = this.state.user?.id
    if (!id || !this.state.ready || this.state.error || row.failure || !changed(row)) return
    row.inFlight = this.write(id, row)
    await row.inFlight
    row.inFlight = undefined
    if (this.rows.get(row.remote.slug) === row) this.update()
  }

  private async write(id: string, row: Row) {
    const { slug } = row.remote
    const current = () => this.rows.get(slug) === row && this.state.user?.id === id
    let retries = 0
    try {
      // Serialize PUTs for a given problem. Keystrokes or bookmark changes
      // received in flight are preserved and sent against the returned revision.
      while (current() && this.state.ready && !this.state.error && changed(row) && !row.failure) {
        const sent = { ...row.edits }
        const body = JSON.stringify({ accountId: id, revision: row.remote.revision, ...sent })
        const response = await fetch('/api/progress/' + slug, {
          method: 'PUT', body, cache: 'no-store', signal: AbortSignal.timeout(12_000),
          headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': this.state.csrfToken },
          keepalive: new TextEncoder().encode(body).length < 60 * 1024,
        })
        if (!current()) return
        if (response.status === 409 && retries++ === 0) {
          const latest = (await loadProgress(id)).items.find(item => item.slug === slug)
          if (!current()) return
          if (!latest) throw new Error()
          reconcile(row, latest)
          continue
        }
        if (response.status === 401 || response.status === 403) throw new SessionChanged()
        const item = response.ok && progressItem(await response.json())
        if (!current()) return
        if (!item || item.slug !== slug || item.revision !== row.remote.revision + 1
          || (sent.draft !== undefined && item.draft !== sent.draft)
          || (sent.bookmarked !== undefined && item.bookmarked !== sent.bookmarked)
          || (sent.practiced !== undefined && item.practiced !== sent.practiced)) throw new Error()
        reconcile(row, item, true)
      }
    } catch (reason) {
      if (!current()) return
      row.failure = 'error'
      if (reason instanceof SessionChanged) void this.refresh()
    }
  }

  resolve(id: string, slug: string, action: 'local' | 'remote' | 'retry') {
    const row = this.rows.get(slug)
    if (this.state.user?.id !== id || !row?.failure) return
    if (row.failure === 'conflict' && action === 'retry') return
    if (action === 'remote') delete row.edits.draft
    row.failure = undefined
    this.edit(id, slug, {})
  }

  flush = async () => {
    const id = this.state.user?.id
    await Promise.all([...this.rows.values()].map(row => this.save(row)))
    return id === this.state.user?.id && ![...this.rows.values()].some(changed)
  }

  retrySync = async () => {
    const id = this.state.user?.id
    await this.refresh()
    if (!id || id !== this.state.user?.id || this.state.error) return false
    for (const [slug, row] of this.rows) {
      if (row.failure === 'error') this.resolve(id, slug, 'retry')
    }
    return this.flush()
  }

  async importDraft(id: string, slug: string, draft: string) {
    if (!this.state.ready || this.state.error || !draft.trim() || !draftFits(draft)
      || !problemSlug.test(slug) || id !== this.state.user?.id) return false
    const existing = this.rows.get(slug)
    if (existing && (existing.remote.draft !== null || existing.edits.draft !== undefined)) return false
    this.edit(id, slug, { draft })
    const row = this.rows.get(slug)
    if (!row) return false
    await this.save(row)
    if (this.rows.get(slug) !== row) return false
    // A concurrent account edit takes priority over an imported guest draft.
    if (row.failure === 'conflict' && row.edits.draft === draft) this.resolve(id, slug, 'remote')
    return row.remote.draft === draft
  }
}
