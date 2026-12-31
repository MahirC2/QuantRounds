import { debuggingIncidents } from './market-data-debugging'
import { marketMakingId, traderDrills } from './quant-trader'
import type { ActivityDay, ProgressCount } from './progress-data'
import { statusOf, topicsOf, type Progress } from './problem-filter'
import type { ProblemSummary } from './problems'

export function overview(problems: ProblemSummary[], progress: Progress) {
  const totals = { Solved: 0, Attempted: 0, Practiced: 0, 'Not started': 0 }
  for (const problem of problems) totals[statusOf(problem.slug, progress)]++
  const topics = topicsOf(problems).map(topic => {
    const group = problems.filter(problem => problem.topic === topic)
    return { topic, total: group.length, solved: group.filter(problem => progress.solved.has(problem.slug)).length }
  })
  return { totals, topics }
}

export function developerRating(problems: readonly ProblemSummary[], solved: ReadonlySet<string>,
  firstAcceptedAt: ReadonlyMap<string, string>, now: Date) {
  const points = { Easy: 25, Medium: 40, Hard: 60 }
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  let rating = 1000
  let gainedThisMonth = 0
  for (const problem of problems) {
    if (!solved.has(problem.slug)) continue
    const earned = points[problem.difficulty]
    rating += earned
    const accepted = Date.parse(firstAcceptedAt.get(problem.slug) ?? '')
    if (accepted >= monthStart && accepted <= now.getTime()) gainedThisMonth += earned
  }
  return { rating, gainedThisMonth }
}

export function traderRating(firstCorrectAt: ReadonlyMap<string, string>, now: Date) {
  const points = 25
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  let rating = 1000
  let gainedThisMonth = 0
  for (const { id } of traderDrills) {
    const accepted = Date.parse(firstCorrectAt.get(id) ?? '')
    if (!Number.isFinite(accepted)) continue
    rating += points
    if (accepted >= monthStart && accepted <= now.getTime()) gainedThisMonth += points
  }
  return { rating, gainedThisMonth }
}

export function skillProfile(problems: readonly ProblemSummary[], codingSolved: ReadonlySet<string>, tradingDone: ReadonlySet<string>) {
  const systems = new Set(['Market Data', 'Networking', 'Trading Systems', 'Order Books'])
  const mathematics = traderDrills.filter(drill =>
    drill.id.startsWith('math-') || drill.topic === 'Probability' ||
    drill.topic === 'Expected value' || drill.topic === 'Statistics').map(drill => drill.id)
  function count(label: string, ids: readonly string[], completed: ReadonlySet<string>) {
    return { label, total: ids.length, completed: ids.filter(id => completed.has(id)).length }
  }
  return [
    count('C++', problems.map(problem => problem.slug), codingSolved),
    count('Systems', problems.filter(problem => systems.has(problem.topic)).map(problem => problem.slug), codingSolved),
    count('Trading', traderDrills.map(drill => drill.id).concat(marketMakingId), tradingDone),
    count('Mathematics', mathematics, tradingDone),
    count('Debugging', problems.filter(problem => Object.hasOwn(debuggingIncidents, problem.slug)).map(problem => problem.slug), codingSolved),
    count('Performance', problems.filter(problem => problem.topic === 'Performance').map(problem => problem.slug), codingSolved),
  ]
}

export function gradingStats(counts: ProgressCount[]) {
  const submissions = counts.reduce((sum, item) => sum + item.attempted, 0)
  const accepted = counts.reduce((sum, item) => sum + item.accepted, 0)
  return { submissions, accepted, rate: submissions ? Math.round(1000 * accepted / submissions) / 10 : null }
}

const day = 86_400_000
const key = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10)

export function calendar(activity: ActivityDay[], now: Date) {
  const counts = new Map(activity.map(row => [row.date, row.count]))
  const today = Date.parse(key(now.getTime()))
  // Today's streak stays active through midnight UTC if yesterday was active.
  const last = counts.has(key(today)) ? today : today - day
  let streak = 0
  while (counts.has(key(last - streak * day))) streak++

  const weekday = (now.getUTCDay() + 6) % 7
  const first = today - (25 * 7 + weekday) * day
  const days = Array.from({ length: 25 * 7 + weekday + 1 }, (_, index) => {
    const date = key(first + index * day)
    const count = counts.get(date) ?? 0
    return { date, count, level: count >= 8 ? 4 : count >= 4 ? 3 : count >= 2 ? 2 : count }
  })
  return { streak, days }
}
