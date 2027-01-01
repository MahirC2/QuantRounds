import { companies, companyTags } from './company-tags'
import { accessTiers, questionTier } from './question-access'
import { questionNumber } from './question-number'
import { difficulties, type ProblemSummary } from './problems'

export const tracks = ['development', 'trading'] as const
export type Track = typeof tracks[number]

export type Filters = {
  track: Track | ''
  q: string
  topic: string
  difficulty: string
  company: string
  access: string
  status: string
  saved: boolean
  sort: string
  page?: number
}

type FilterableProblem = Pick<ProblemSummary, 'slug' | 'title' | 'summary' | 'topic' | 'position' | 'difficulty'>
  & { track?: Track }

export type Progress = { saved: Set<string>; solved: Set<string>; attempted?: Set<string>; practiced?: Set<string> }

export const statuses = ['Solved', 'Attempted', 'Practiced', 'Not started', 'Unsolved'] as const

export function statusOf(slug: string, progress: Progress) {
  if (progress.solved.has(slug)) return 'Solved'
  if (progress.attempted?.has(slug)) return 'Attempted'
  if (progress.practiced?.has(slug)) return 'Practiced'
  return 'Not started'
}

export function readFilters(params: Pick<URLSearchParams, 'get'>, topics: string[]): Filters {
  function choice(key: string, allowed: readonly string[]) {
    const value = params.get(key)
    return value && allowed.includes(value) ? value : ''
  }
  const track = params.get('track')
  const trading = track === 'trading'
  const page = Number(params.get('page'))
  return {
    track: track === 'development' || track === 'trading' ? track : '',
    q: params.get('q')?.slice(0, 120) ?? '',
    topic: choice('topic', topics),
    difficulty: choice('difficulty', difficulties),
    company: choice('company', companies),
    access: choice('access', accessTiers),
    status: trading && params.get('status') === 'Practiced' ? '' : choice('status', statuses),
    saved: params.get('saved') === '1',
    sort: choice('sort', ['Difficulty', 'Title']),
    ...(Number.isSafeInteger(page) && page > 1 ? { page } : {}),
  }
}

export function filterQuery(filters: Partial<Filters>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value === true ? '1' : String(value))
  }
  return params.size ? '?' + params.toString() : ''
}

export function topicsOf(problems: readonly Pick<ProblemSummary, 'topic'>[]) {
  return [...new Set(problems.map(item => item.topic))].sort()
}

export function filterProblems<T extends FilterableProblem>(problems: readonly T[], filters: Filters, progress: Progress, currentSlug?: string) {
  const query = filters.q.toLowerCase().trim()
  const code = /^#?([dt])[- ]?(\d+)$/.exec(query)
  const terms = query.split(/\s+/)
  const matches = problems.filter(({ slug, title, summary, topic, difficulty, position, track = 'development' }) => {
    if (currentSlug === slug) return true
    if (filters.track && filters.track !== track) return false
    if (filters.topic && filters.topic !== topic) return false
    if (filters.difficulty && filters.difficulty !== difficulty) return false
    if (filters.access && filters.access !== questionTier(track, slug)) return false
    const tags = companyTags(slug)
    if (filters.company && !tags.some(tag => tag.company === filters.company)) return false
    if (filters.saved && !progress.saved.has(slug)) return false
    if (filters.status === 'Unsolved' ? progress.solved.has(slug)
      : filters.status && filters.status !== statusOf(slug, progress)) return false
    if (!query) return true
    const number = questionNumber(track, position)
    if (code) return number?.toLowerCase() === code[1] + '-' + String(Number(code[2])).padStart(3, '0')
    const text = [slug, title, summary, topic, difficulty, track, number, track === 'development' ? 'C++' : 'numerical',
      ...tags.map(tag => tag.company)].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  })
  if (filters.sort === 'Difficulty') matches.sort((a, b) =>
    difficulties.indexOf(a.difficulty) - difficulties.indexOf(b.difficulty))
  if (filters.sort === 'Title') matches.sort((a, b) => a.title.localeCompare(b.title, 'en'))
  return matches
}
