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
