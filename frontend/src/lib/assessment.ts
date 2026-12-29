import type { Problem } from './problems'
import { submissionId, submissionView, type Submission } from './submissions'

export const assessmentHref = '/learn/assessment'
export const assessmentMinutes = 45
export const assessmentDuration = assessmentMinutes * 60_000
export const assessmentSlugs = ['packet-batching', 'queue-fill'] as const
export const assessmentStorageKey = 'quant-developer-assessment:v1'

export type AssessmentSlug = typeof assessmentSlugs[number]
export type AssessmentProblem = Pick<Problem, 'title' | 'topic' | 'difficulty' | 'description' | 'constraints' | 'starter' | 'cases'>
  & { slug: AssessmentSlug }
type Answer = { draft?: string; submission?: { source: string; view: Submission } }
export type AssessmentAttempt = {
  id: string
  startedAt: number
  finishedAt?: number
  selected: AssessmentSlug
  answers: Partial<Record<AssessmentSlug, Answer>>
}

export function assessmentProblem(problem: Problem, slug: AssessmentSlug): AssessmentProblem | undefined {
  if (problem.slug !== slug) return
  const { title, topic, difficulty, description, constraints, starter, cases } = problem
  return { slug, title, topic, difficulty, description, constraints, starter, cases }
}

export function newAttempt(id: string, now: number): AssessmentAttempt {
  return { id, startedAt: now, selected: assessmentSlugs[0], answers: {} }
}

export function readAttempt(value: string): AssessmentAttempt | undefined {
  try {
    const data = JSON.parse(value) as AssessmentAttempt
    if (!data || typeof data.id !== 'string' || !submissionId.test(data.id)
      || !Number.isSafeInteger(data.startedAt) || data.startedAt <= 0
      || !assessmentSlugs.includes(data.selected)) return
    const { id, selected, startedAt, finishedAt } = data
    if (finishedAt !== undefined && (!Number.isSafeInteger(finishedAt) || finishedAt < startedAt
      || finishedAt > startedAt + assessmentDuration)) return
    const answers: AssessmentAttempt['answers'] = {}
    for (const slug of assessmentSlugs) {
      const item = data.answers?.[slug]
      if (!item) continue
      const view = submissionView(item.submission?.view)
      answers[slug] = {
        draft: typeof item.draft === 'string' ? item.draft : undefined,
        submission: view?.slug === slug && typeof item.submission?.source === 'string'
          ? { source: item.submission.source, view }
          : undefined,
      }
    }
    return { id, startedAt, selected, finishedAt, answers }
  } catch {
    return undefined
  }
}

export function timeRemaining(attempt: AssessmentAttempt, now: number) {
  if (attempt.finishedAt !== undefined) return 0
  return Math.min(assessmentDuration, Math.max(0, attempt.startedAt + assessmentDuration - now))
}

export function clockLabel(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000)
  return [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':')
}

export function updateAttempt(
  value: string, id: string, update: (attempt: AssessmentAttempt) => AssessmentAttempt,
) {
  const attempt = readAttempt(value)
  if (attempt?.id !== id) return value
  const next = update(attempt)
  return next === attempt ? value : JSON.stringify(next)
}
