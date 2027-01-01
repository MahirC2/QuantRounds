import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cache } from 'react'
import { toProblem, toSummary, type Problem, type ProblemContent, type ProblemSummary } from './problems'

const directory = join(process.cwd(), 'content', 'problems')
type FileProblem = ProblemContent & { position: number }

export async function readBundledProblems(): Promise<FileProblem[]> {
  const files = (await readdir(directory)).filter(file => file.endsWith('.json'))
  const problems = await Promise.all(files.map(async file => {
    const problem: FileProblem = JSON.parse(await readFile(join(directory, file), 'utf8'))
    if (file !== problem.slug + '.json') throw new Error(`Invalid problem filename: ${file}`)
    return problem
  }))
  return problems.sort((a, b) => a.position - b.position)
}

const bundled = cache(readBundledProblems)

export const lockedProblem = Symbol('locked problem')

async function request(path: string, session?: string) {
  return fetch(new URL('/api/problems' + path, process.env.BACKEND_URL), {
    cache: 'no-store',
    headers: session ? { Cookie: session } : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
  })
}

// File mode keeps the frontend-only workflow. A managed bank never falls back
// to its seed files, even if the API is down or a problem was unpublished.
export const getCatalog = cache(async (): Promise<ProblemSummary[] | null> => {
  if (!process.env.BACKEND_URL) return (await bundled()).map(toSummary)
  try {
    const response = await request('')
    if (!response.ok) return null
    const summaries: ProblemSummary[] = await response.json()
    if (!Array.isArray(summaries)) return null
    if (summaries.every(summary => summary.position)) return summaries
    // Older API instances omit the position. Look up IDs without changing which questions are published.
    const positions = new Map((await bundled()).map(({ slug, position }) => [slug, position]))
    return summaries.map(summary => ({ ...summary, position: summary.position ?? positions.get(summary.slug) }))
  } catch {
    return null
  }
})

export const getProblem = cache(async (slug: string, session?: string): Promise<Problem | typeof lockedProblem | undefined | null> => {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return undefined
  if (!process.env.BACKEND_URL) {
    const problem = (await bundled()).find(item => item.slug === slug)
    return problem && toProblem(problem)
  }
  try {
    const response = await request('/' + slug, session)
    if (response.status === 402) return lockedProblem
    if (response.status === 404) return undefined
    if (!response.ok) return null
    const content: ProblemContent = await response.json()
    return content.slug === slug ? toProblem(content) : null
  } catch {
    return null
  }
})
