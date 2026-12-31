'use client'

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { ProblemSummary } from './problems'
import { draftFits } from './progress-data'
import { ProgressStore, type SaveStatus } from './progress-store'

export type { ProgressItem, ProgressCount, ActivityDay } from './progress-data'
export type { SaveStatus } from './progress-store'

const Context = createContext<ProgressStore | null>(null)

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new ProgressStore())

  useEffect(() => {
    // A restored tab may fire pageshow, visibilitychange and focus together.
    // Avoid needlessly requesting multiple new sessions or CSRF tokens.
    let timer: number
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void store.refresh(), 0)
    }
    const flush = () => { void store.flush() }
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh() }
    const visibility = () => {
      if (document.hidden) flush()
      else refresh()
    }
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('pagehide', flush)
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [store])

  return <Context.Provider value={store}>{children}</Context.Provider>
}

function useStore() {
  const store = useContext(Context)
  if (!store) throw new Error('ProgressProvider is required')
  const state = useSyncExternalStore(store.subscribe, store.snapshot, store.initial)
  return { store, state }
}

// Keep guest data available even when a browser blocks storage. These v1 keys
// include the original browser-only drafts, bookmarks and public run passes.
const memory = new Map<string, string>()
const eventName = 'quantrounds:storage'
const prefix = 'quantrounds:v1:'

function read(key: string) {
  if (memory.has(key)) return memory.get(key)!
  try { return localStorage.getItem(prefix + key) } catch { return null }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(prefix + key, value)
    memory.delete(key)
  } catch {
    memory.set(key, value)
  }
  window.dispatchEvent(new Event(eventName))
}

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(eventName, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(eventName, callback)
  }
}

export function useAccountProgress() {
  const { state, store } = useStore()
  const id = state.user?.id
  const guestDrafts = useCallback((slugs: string[]) => {
    const current = store.snapshot()
    if (!id || current.user?.id !== id || !current.ready || current.error) return []
    return [...new Set(slugs)].flatMap(slug => {
      const draft = read('draft:' + slug)
      if (!draft?.trim() || !draftFits(draft) || current.items.some(item => item.slug === slug && item.draft !== null)) return []
      return [{ slug, draft }]
    })
  }, [id, store])

  const importDrafts = useCallback(async (slugs: string[]) => {
    if (!id) return 0
    let count = 0
    for (const { slug, draft } of guestDrafts(slugs)) {
      if (await store.importDraft(id, slug, draft)) count++
    }
    return count
  }, [id, store, guestDrafts])

  return { ...state, refresh: store.refresh, flush: store.flush, retrySync: store.retrySync, guestDrafts, importDrafts }
}

export function useLocalValue(key: string, fallback: string) {
  const { state, store } = useStore()
  const id = state.user?.id
  const name = id ? 'account:' + id + ':' + key : key
  const value = useSyncExternalStore(subscribe,
    () => state.ready && !state.error ? read(name) ?? fallback : fallback, () => fallback)
  const save = useCallback((next: string | ((previous: string) => string)) => {
    const current = store.snapshot()
    if (!current.ready || current.error || current.user?.id !== id) return
    const previous = read(name) ?? fallback
    const value = typeof next === 'function' ? next(previous) : next
    if (value !== previous) write(name, value)
  }, [store, id, name, fallback])
  return [value, save] as const
}

export function useDraft(slug: string, starter: string) {
  const { state, store } = useStore()
  const id = state.user?.id
  const guest = useSyncExternalStore(subscribe, () => !id && state.ready ? read('draft:' + slug) : null, () => null)
  const code = (id ? state.items.find(item => item.slug === slug)?.draft : guest) ?? starter
  const status: SaveStatus = !state.ready ? 'loading' : !id ? 'local' : state.status.get(slug) ?? 'saved'
  const saveCode = useCallback((code: string) => {
    if (id) store.edit(id, slug, { draft: code })
    else if (store.snapshot().ready && !store.snapshot().user) write('draft:' + slug, code)
  }, [store, id, slug])
  return {
    code, saveCode, status,
    retry: () => id && store.resolve(id, slug, 'retry'),
    useRemote: () => id && store.resolve(id, slug, 'remote'),
    keepMine: () => id && store.resolve(id, slug, 'local'),
  }
}

// A single subscription for a whole list. Only the guest flag snapshot changes
// on storage events, so unrelated browser edits don't trigger a catalog render.
function guestFlags(slug: string) {
  const saved = read('saved:' + slug) === 'yes'
  const accepted = read('accepted:' + slug) === 'yes'
  const attempted = accepted || read('attempted:' + slug) === 'yes'
  const practiced = read('solved:' + slug) === 'yes'
  return (Number(saved) + 2 * Number(accepted) + 4 * Number(attempted) + 8 * Number(practiced)).toString(16)
}

export function useProgress(problems: Pick<ProblemSummary, 'slug'>[]) {
  const { state } = useStore()
  const flags = useSyncExternalStore(subscribe,
    () => state.ready && !state.user ? problems.map(({ slug }) => guestFlags(slug)).join('') : '', () => '')
  const saved = new Set<string>()
  const solved = new Set<string>()
  const firstAcceptedAt = new Map<string, string>()
  const attempted = new Set<string>()
  const practiced = new Set<string>()
  problems.forEach(({ slug }, i) => {
    const value = parseInt(flags[i], 16)
    const item = state.items.find(item => item.slug === slug)
    const counts = state.counts.find(item => item.slug === slug)
    if (value & 1 || item?.bookmarked) saved.add(slug)
    if (value & 2 || counts?.accepted) {
      solved.add(slug)
      const time = state.user ? counts?.firstAcceptedAt : read('first-accepted-at:' + slug)
      if (time) firstAcceptedAt.set(slug, time)
    }
    if (value & 4 || counts?.attempted) attempted.add(slug)
    if (value & 8 || item?.practiced) practiced.add(slug)
  })
  return { saved, solved, attempted, practiced, firstAcceptedAt }
}

export function useProblemFlags(slug: string) {
  const { store, state } = useStore()
  const id = state.user?.id
  const flags = useProgress([{ slug }])
  const saved = flags.saved.has(slug)
  const change = useCallback((key: 'saved' | 'solved' | 'attempted', yes: boolean) => {
    if (!store.snapshot().ready || id !== store.snapshot().user?.id) return
    if (!id) write(key + ':' + slug, yes ? 'yes' : '')
    else if (key === 'saved') store.edit(id, slug, { bookmarked: yes })
    else if (key === 'solved') store.edit(id, slug, { practiced: yes })
    // Only the submission worker can award a graded result on an account.
    else void store.refresh()
  }, [store, id, slug])
  const markPracticed = useCallback(() => change('solved', true), [change])
  const markAttempted = useCallback(() => change('attempted', true), [change])
  const markAccepted = useCallback((finishedAt?: string) => {
    if (!store.snapshot().ready || id !== store.snapshot().user?.id) return
    if (id) {
      void store.refresh()
      return
    }
    // A solved flag from an older browser has no date. Repeated solves must not add a monthly gain.
    if (read('accepted:' + slug) === 'yes') return
    if (finishedAt) write('first-accepted-at:' + slug, finishedAt)
    write('accepted:' + slug, 'yes')
  }, [store, id, slug])
  return {
    saved,
    toggleSaved: () => change('saved', !saved),
    solved: flags.solved.has(slug),
    attempted: flags.attempted.has(slug),
    practiced: flags.practiced.has(slug),
    markPracticed, markAccepted, markAttempted,
  }
}
