import { benchmarkView, orderBookPerformanceSlug, type Benchmark } from './performance-lab'

export const maxSourceBytes = 32 * 1024
export const submissionId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export const problemSlug = /^[a-z0-9]+(-[a-z0-9]+)*$/

const statuses = [
  'QUEUED', 'RUNNING', 'ACCEPTED', 'WRONG_ANSWER', 'COMPILATION_ERROR',
  'RUNTIME_ERROR', 'TIME_LIMIT_EXCEEDED', 'GRADER_ERROR',
] as const

export type Submission = {
  id: string
  slug: string
  status: typeof statuses[number]
  passed: number
  total: number
  timeMs?: number
  memoryKiB?: number
  finishedAt?: string
  benchmark?: Benchmark
}

export function hasMetrics(view: Submission) {
  return view.timeMs !== undefined || view.memoryKiB !== undefined
}

// Explicitly project the result. The browser must never receive source,
// grader responses, diagnostics, or private test data through this endpoint.
export function submissionView(payload: unknown): Submission | undefined {
  if (!payload || typeof payload !== 'object') return
  const { id, slug, status, passed, total, timeMs, memoryKiB, benchmark, finishedAt } = payload as Submission
  if (typeof id !== 'string' || !submissionId.test(id) || typeof slug !== 'string' || !problemSlug.test(slug)) return
  if (!statuses.includes(status) || !Number.isSafeInteger(passed) || !Number.isSafeInteger(total)
    || passed < 0 || total <= 0 || passed > total || (status === 'ACCEPTED' && passed !== total)) return
  const result: Submission = { id, slug, status, passed, total }
  // Only execution can produce measurements. Keep a valid verdict even when
  // an optional measurement is missing or outside the API's supported range.
  if (pending(result) || status === 'GRADER_ERROR' || status === 'COMPILATION_ERROR') return result
  if (typeof timeMs === 'number' && timeMs >= 0 && timeMs <= 60_000 && Number(timeMs.toFixed(3)) === timeMs) {
    result.timeMs = timeMs
  }
  if (typeof memoryKiB === 'number' && Number.isInteger(memoryKiB) && memoryKiB >= 0 && memoryKiB <= 1_048_576) {
    result.memoryKiB = memoryKiB
  }
  if (status === 'ACCEPTED' && typeof finishedAt === 'string' && Number.isFinite(Date.parse(finishedAt))) {
    result.finishedAt = finishedAt
  }
  if (status === 'ACCEPTED' && slug === orderBookPerformanceSlug && total === 13) {
    const comparison = benchmarkView(benchmark)
    if (comparison) result.benchmark = comparison
  }
  return result
}

export function pending(submission: Submission) {
  return submission.status === 'QUEUED' || submission.status === 'RUNNING'
}
