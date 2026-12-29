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
}

// Explicitly project the result. The browser must never receive source,
// grader responses, diagnostics, or private test data through this endpoint.
export function submissionView(payload: unknown): Submission | undefined {
  if (!payload || typeof payload !== 'object') return
  const { id, slug, status, passed, total } = payload as Submission
  if (typeof id !== 'string' || !submissionId.test(id) || typeof slug !== 'string' || !problemSlug.test(slug)) return
  if (!statuses.includes(status) || !Number.isSafeInteger(passed) || !Number.isSafeInteger(total)
    || passed < 0 || total <= 0 || passed > total || (status === 'ACCEPTED' && passed !== total)) return
  return { id, slug, status, passed, total }
}

export function pending(submission: Submission) {
  return submission.status === 'QUEUED' || submission.status === 'RUNNING'
}
