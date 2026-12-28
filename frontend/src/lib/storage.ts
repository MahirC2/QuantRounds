'use client'

import { useCallback, useSyncExternalStore } from 'react'

// Keep the in-memory version usable even when a browser blocks storage.
const memory = new Map<string, string>()
const eventName = 'quantrounds:storage'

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
  const name = 'quantrounds:v1:' + key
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
