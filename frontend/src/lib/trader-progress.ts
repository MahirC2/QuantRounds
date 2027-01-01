'use client'

import { exchangeLabId, exchangeScenarios } from './exchange-lab'
import { marketMakingId, traderDrills } from './quant-trader'
import { useAccountProgress, useLocalValue } from './storage'
import type { TraderGrade } from './trader-grade'

export function useExchangeLabProgress() {
  const [raw, save] = useLocalValue('quant-trader:exchange-lab', '')
  const completed = new Set(raw.split(','))
  const count = exchangeScenarios.filter(scenario => completed.has(scenario.id)).length

  return {
    completed, count, complete: count === exchangeScenarios.length,
    markCorrect: (id: string) => save(previous => {
      const ids = new Set(previous.split(','))
      if (exchangeScenarios.some(scenario => scenario.id === id)) ids.add(id)
      return exchangeScenarios.filter(scenario => ids.has(scenario.id)).map(scenario => scenario.id).join(',')
    }),
  }
}

function guestResults(raw: string) {
  const results = new Map<string, string | null>()
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return results
    for (const { id } of traderDrills) {
      const date: unknown = Object.hasOwn(value, id) && (value as Record<string, unknown>)[id]
      if (date === null || (typeof date === 'string' && Number.isFinite(Date.parse(date)))) results.set(id, date)
    }
  } catch {
    // An unreadable local record can be replaced by the next graded answer.
  }
  return results
}

export function useTraderProgress() {
  const { user, trading, refresh } = useAccountProgress()
  const exchangeLab = useExchangeLabProgress()
  const [drills] = useLocalValue('quant-trader:drills', '')
  const [attempts] = useLocalValue('quant-trader:attempted-drills', '')
  const [grades, saveGrades] = useLocalValue('quant-trader:grades', '{}')
  const [simulator, setSimulator] = useLocalValue('quant-trader:market-making:completed', '')
  const solved = new Set(drills.split(',').filter(Boolean))
  const attempted = new Set(attempts.split(',').filter(Boolean))
  const firstCorrectAt = new Map<string, string>()
  const results = user ? (trading ?? []).map(row => [row.id, row.firstCorrectAt] as const) : guestResults(grades)
  for (const [id, date] of results) {
    attempted.add(id)
    if (date) {
      solved.add(id)
      firstCorrectAt.set(id, date)
    }
  }
  if (simulator === 'yes') solved.add(marketMakingId)
  if (exchangeLab.complete) solved.add(exchangeLabId)

  return {
    solved,
    attempted,
    firstCorrectAt,
    recordGrade: (id: string, grade: TraderGrade) => {
      if (grade.verdict === 'invalid') return
      if (user) return refresh()
      saveGrades(previous => {
        const results = guestResults(previous)
        results.set(id, results.get(id) ?? grade.firstCorrectAt)
        return JSON.stringify(Object.fromEntries(results))
      })
    },
    markMarketMakingComplete: () => setSimulator('yes'),
  }
}

export function useTraderBookmarks() {
  const [bookmarks, save] = useLocalValue('quant-trader:saved-drills', '')
  function toggleSaved(id: string) {
    save(previous => {
      const saved = new Set(previous.split(',').filter(Boolean))
      if (saved.has(id)) saved.delete(id)
      else saved.add(id)
      return [...saved].join(',')
    })
  }
  return { saved: new Set(bookmarks.split(',').filter(Boolean)), toggleSaved }
}
