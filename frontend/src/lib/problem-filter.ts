import { difficulties, type ProblemSummary } from './problems'

export type Filters = {
  q: string
  topic: string
  difficulty: string
  status: string
  saved: boolean
  sort: string
}

export type Progress = { saved: Set<string>; solved: Set<string> }

export function readFilters(params: Pick<URLSearchParams, 'get'>, topics: string[]): Filters {
  function choice(key: string, allowed: readonly string[]) {
    const value = params.get(key)
    return value && allowed.includes(value) ? value : ''
  }
  return {
    q: params.get('q')?.slice(0, 120) ?? '',
    topic: choice('topic', topics),
    difficulty: choice('difficulty', difficulties),
    status: choice('status', ['Solved', 'Unsolved']),
    saved: params.get('saved') === '1',
    sort: choice('sort', ['Difficulty', 'Title']),
  }
}

export function filterQuery(filters: Partial<Filters>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value === true ? '1' : value)
  }
  return params.size ? '?' + params.toString() : ''
}

export function topicsOf(problems: ProblemSummary[]) {
  return [...new Set(problems.map(item => item.topic))].sort()
}

export function filterProblems(problems: ProblemSummary[], filters: Filters, { saved, solved }: Progress, currentSlug?: string) {
  const terms = filters.q.toLowerCase().trim().split(/\s+/)
  const matches = problems.filter(({ slug, title, summary, topic, difficulty }) => {
    if (currentSlug === slug) return true
    if (filters.topic && filters.topic !== topic) return false
    if (filters.difficulty && filters.difficulty !== difficulty) return false
    if (filters.saved && !saved.has(slug)) return false
    if (filters.status && (filters.status === 'Solved') !== solved.has(slug)) return false
    const text = [slug, title, summary, topic, difficulty].join(' ').toLowerCase()
    return terms.every(term => text.includes(term))
  })
  if (filters.sort === 'Difficulty') matches.sort((a, b) =>
    difficulties.indexOf(a.difficulty) - difficulties.indexOf(b.difficulty))
  if (filters.sort === 'Title') matches.sort((a, b) => a.title.localeCompare(b.title, 'en'))
  return matches
}
