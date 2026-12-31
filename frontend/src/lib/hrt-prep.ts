import type { ProblemSummary } from './problems'

export const hrtPrepId = 'hrt-software-engineering'
export const hrtPrepHref = '/learn/' + hrtPrepId
export const hrtInterviewSource = 'https://www.hudsonrivertrading.com/hrtbeat/engineering-and-interviewing-at-hrt/'

const sections = [
  { id: 'coding', title: 'Coding', topic: 'Data Structures', slugs: ['market-data-gap', 'lru-cache-misses'] },
  { id: 'debugging', title: 'Debugging', topic: 'Performance', slugs: ['ring-buffer-overruns', 'replay-window'] },
  { id: 'technical-design', title: 'Technical Design', topic: 'Networking', slugs: ['packet-batching', 'packet-reassembly'] },
] as const

export type HrtSectionId = typeof sections[number]['id']

export const hrtPrepSlugs = sections.flatMap(({ slugs }): readonly string[] => slugs)

export function hrtPrepSections(catalog: readonly ProblemSummary[]) {
  return sections.map(({ slugs, ...section }) => ({
    ...section,
    problems: slugs.flatMap(slug => {
      const problem = catalog.find(item => item.slug === slug)
      return problem ? [problem] : []
    }),
  }))
}
