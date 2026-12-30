import type { ProblemSummary } from './problems'
import { marketDataCapstoneHref, marketDataCapstoneSlug } from './market-data-replay'

export const learnHref = '/learn'
export const pathHref = learnHref + '/quant-developer'
export const pathId = 'quant-developer'

const curriculum = [
  {
    id: 'cpp-performance',
    title: 'C++ Performance',
    topic: 'Performance',
    lesson: {
      title: 'Follow the memory accesses',
      concept: 'Two algorithms with the same time complexity can behave differently on a CPU. A sequential scan of a vector tends to reuse the cache lines it brings into memory. A pointer-heavy structure may jump between cache lines. For a fixed-size window, think about what you can update when an item enters or leaves instead of scanning the whole window again.',
      example: 'With 64-byte cache lines, reading four bytes at offset 62 touches two lines. Moving the same read to offset 60 fits it into one.',
    },
    slugs: ['cache-lines-touched', 'lru-cache-misses', 'ring-buffer-overruns', 'quietest-window',
      'latency-percentile', 'rolling-median'],
  },
  {
    id: 'market-data-networking',
    title: 'Market Data & Networking',
    topic: 'Networking',
    lesson: {
      title: 'Track sequence and time separately',
      concept: 'Sequence numbers tell a feed handler which messages have arrived and which are missing. Arrival times tell it how long to keep replay history, when to refill a rate limit, or whether an update falls in a time window. Batching cuts the number of packets but can delay the oldest update. Define what your handler does with gaps, duplicates, and out-of-order data before choosing a buffer.',
      example: 'If messages 101, 102, and 104 arrive, 103 is the first missing sequence. Buffering 104 while recovering 103 lets you apply both updates in sequence.',
    },
    slugs: ['market-data-gap', 'packet-batching', 'replay-window', 'token-bucket',
      'peak-trade-volume', 'packet-reassembly'],
  },
  {
    id: 'exchange-mechanics',
    title: 'Exchange Mechanics',
    topic: 'Order Books',
    lesson: {
      title: 'Apply the matching rules in order',
      concept: 'The bid is the best resting buy price, and the ask is the best resting sell price. In a continuous book with price-time priority, a marketable order trades against the best eligible price first, then older orders at that price. Partial fills change both remaining quantity and exposure. An opening auction instead selects a single clearing price using its volume and tie-breaking rules.',
      example: 'A buy limit order for four shares at 101 can fill three shares offered at 100 and one at 101. It cannot trade at 102.',
    },
    slugs: ['tightest-spread', 'depth-imbalance', 'volume-weighted-price', 'position-limits',
      'queue-fill', 'sweep-the-book', 'peak-order-exposure', 'auction-clearing-price'],
  },
]

export function pathModules(catalog: readonly ProblemSummary[]) {
  const published = new Map(catalog.map(problem => [problem.slug, problem]))
  return curriculum.map(({ slugs, ...module }) => ({
    ...module,
    problems: slugs.flatMap(slug => {
      const problem = published.get(slug)
      return problem ? [problem] : []
    }),
  }))
}

export type PathModule = ReturnType<typeof pathModules>[number]

export function exerciseProgress<T extends { slug: string }>(exercises: readonly T[], solved: ReadonlySet<string>) {
  return {
    total: exercises.length,
    solved: exercises.filter(exercise => solved.has(exercise.slug)).length,
    next: exercises.find(exercise => !solved.has(exercise.slug)),
  }
}

export function pathProgress(modules: readonly Pick<PathModule, 'problems'>[], solved: ReadonlySet<string>) {
  return exerciseProgress(modules.flatMap(module => module.problems), solved)
}

export function quantDeveloperProgress(modules: readonly PathModule[], capstone: ProblemSummary | undefined,
  solved: ReadonlySet<string>) {
  return pathProgress(capstone ? [...modules, { problems: [capstone] }] : modules, solved)
}

export function pathProblemHref(slug: string, sequence = pathId) {
  if (slug === marketDataCapstoneSlug && sequence === pathId) return marketDataCapstoneHref
  return '/problems/' + slug + '?path=' + sequence
}
