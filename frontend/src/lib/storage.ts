'use client'

import { useCallback, useSyncExternalStore } from 'react'
import type { ProblemSummary } from './problems'

// Keep the in-memory version usable even when a browser blocks storage.
const memory = new Map<string, string>()
const eventName = 'quantrounds:storage'
const prefix = 'quantrounds:v1:'

function read(key: string) {
  if (memory.has(key)) return memory.get(key)!
  try { return localStorage.getItem(key) } catch { return null }
}

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener(eventName, callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener(eventName, callback)
  }
}

export function useLocalValue(key: string, fallback: string) {
  const name = prefix + key
  const value = useSyncExternalStore(subscribe, () => read(name) ?? fallback, () => fallback)
  const save = useCallback((next: string) => {
    try {
      localStorage.setItem(name, next)
      memory.delete(name)
    } catch {
      memory.set(name, next)
    }
    window.dispatchEvent(new Event(eventName))
  }, [name])
  return [value, save] as const
}

// A single subscription for filter counts, membership and progress. A string
// snapshot stays equal across unrelated writes (e.g. each editor keystroke).
export function useProgress(problems: ProblemSummary[]) {
  function snapshot() {
    return problems.map(({ slug }) => {
      const saved = read(prefix + 'saved:' + slug) === 'yes'
      const solved = read(prefix + 'solved:' + slug) === 'yes'
      return Number(saved) + 2 * Number(solved)
    }).join('')
  }
  const flags = useSyncExternalStore(subscribe, snapshot, () => '')
  const saved = new Set<string>()
  const solved = new Set<string>()
  problems.forEach(({ slug }, i) => {
    if (Number(flags[i]) & 1) saved.add(slug)
    if (Number(flags[i]) & 2) solved.add(slug)
  })
  return { saved, solved }
}

export function useProblemFlags(slug: string) {
  const [saved, setSaved] = useLocalValue('saved:' + slug, '')
  const [solved, setSolved] = useLocalValue('solved:' + slug, '')
  return {
    saved: saved === 'yes',
    toggleSaved: () => setSaved(saved ? '' : 'yes'),
    solved: solved === 'yes',
    markSolved: () => setSolved('yes'),
  }
}
