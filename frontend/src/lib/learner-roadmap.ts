import { exchangeLabHref, exchangeLabId, exchangeLabTitle } from './exchange-lab'
import { pathHref, pathModules } from './learning-path'
import { orderBookPerformanceSlug } from './performance-lab'
import type { ProblemSummary } from './problems'
import { marketDataRecoveryExercises } from './practice-playlists'
import { marketMakingHref, marketMakingId, quantTraderHref, traderDrills, traderQuestionHref } from './quant-trader'
import { roadmapPageSize } from './roadmap-navigation'

type RoadmapExercise = { slug: string; title: string; href: string; position?: number }
export type RoadmapStage = { id: string; title: string; description?: string; exercises: RoadmapExercise[] }
export type RoadmapTrack = {
  id: 'development' | 'trading'
  title: string
  description: string
  href: string
  stages: RoadmapStage[]
}

type TopicStage = Omit<RoadmapStage, 'exercises'> & { topics: readonly string[] }

const codingTopics: TopicStage[] = [
  { id: 'cpp-performance', title: 'C++ Performance', description: 'Work with memory, caches, and timing.', topics: ['Performance'] },
  { id: 'market-data-networking', title: 'Market Data & Networking', description: 'Process market feeds and network events.', topics: ['Market Data', 'Networking'] },
  { id: 'exchange-mechanics', title: 'Exchange Mechanics', description: 'Model order books and exchange rules.', topics: ['Order Books', 'Trading Systems'] },
  { id: 'algorithms', title: 'Data Structures & Algorithms', description: 'Choose efficient algorithms for arrays, queues, and time series.', topics: ['Data Structures', 'Algorithms', 'Time Series'] },
  { id: 'concurrency', title: 'Concurrency', description: 'Reason about shared state and concurrent workloads.', topics: ['Concurrency'] },
  { id: 'recovery', title: 'Market Data Recovery', description: 'Recover feeds and debug production incidents.', topics: ['Reliability'] },
  { id: 'execution-risk', title: 'Execution & Risk', description: 'Track fills, exposure, and order limits.', topics: ['Execution', 'Risk'] },
]

const tradingTopics: TopicStage[] = [
  { id: 'probability', title: 'Probability & Counting', description: 'Count outcomes and reason about uncertainty.', topics: ['Probability', 'Combinatorics', 'Logic puzzles'] },
  { id: 'expected-value', title: 'Expected Value & Games', description: 'Price bets, compare strategies, and practice mental math.', topics: ['Expected value', 'Betting games', 'Mental math'] },
  { id: 'statistics', title: 'Statistics & Signals', description: 'Estimate quantities and reason about time series and signals.', topics: ['Statistics', 'Statistical arbitrage', 'Stochastic processes'] },
  { id: 'market-microstructure', title: 'Market Microstructure', description: 'Work with quotes, queues, fills, and auctions.', topics: ['Market microstructure', 'Queue priority', 'Auction mechanics', 'Latency and fills', 'Market making'] },
  { id: 'inventory-risk', title: 'Inventory & Portfolio Risk', description: 'Measure exposure and size hedges.', topics: ['Inventory risk', 'Portfolio risk'] },
  { id: exchangeLabId, title: 'Exchange Lab', description: 'Predict and replay limit-order fills under Coinbase Exchange rules.', topics: [] },
  { id: 'order-execution', title: 'Order Execution', description: 'Measure execution quality and account for trading costs.', topics: ['Order execution', 'Trading costs', 'Execution benchmarks', 'Performance measurement'] },
  { id: 'derivatives', title: 'Options & Volatility', description: 'Price options and manage sensitivity to market moves.', topics: ['Derivatives', 'Options parity', 'Option Greeks', 'Volatility'] },
  { id: 'rates-and-fx', title: 'Rates, Futures & FX', description: 'Compare instruments using carry, funding, and relative value.', topics: ['Fixed income', 'Futures', 'FX and carry', 'Funding', 'Relative value'] },
]

function assignTopics(plans: readonly TopicStage[], entries: readonly (RoadmapExercise & { topic: string })[],
  fallback: RoadmapStage, seeded: ReadonlyMap<string, RoadmapExercise[]> = new Map()): RoadmapStage[] {
  const stages = plans.map(({ id, title, description }) => ({ id, title, description, exercises: [...(seeded.get(id) ?? [])] }))
  const byTopic = new Map(plans.flatMap(({ topics }, index) => topics.map(topic => [topic, stages[index]] as const)))
  for (const { topic, ...exercise } of entries) {
    (byTopic.get(topic) ?? fallback).exercises.push(exercise)
  }
  return [...stages, fallback].filter(stage => stage.exercises.length > 0)
}

export function developmentRoadmap(catalog: readonly ProblemSummary[]): RoadmapTrack {
  const codingExercise = ({ slug, title, position }: ProblemSummary): RoadmapExercise =>
    ({ slug, title, position, href: '/problems/' + slug })
  const modules = pathModules(catalog)
  const core = new Set(modules.flatMap(module => module.problems.map(problem => problem.slug)))
  const recovery = marketDataRecoveryExercises(catalog).filter(exercise => !core.has(exercise.slug))
  const performance = catalog.find(exercise => exercise.slug === orderBookPerformanceSlug)
  const assigned = new Set([...core, ...recovery.map(item => item.slug), orderBookPerformanceSlug])
  const seeded = new Map(modules.map(({ id, problems }) => [id, problems.map(codingExercise)]))
  seeded.set('recovery', recovery.map(codingExercise))
  const stages = assignTopics(codingTopics,
    catalog.filter(problem => !assigned.has(problem.slug)).map(problem => ({ ...codingExercise(problem), topic: problem.topic })),
    { id: 'additional-practice', title: 'Additional C++ Practice', exercises: [] }, seeded)
  if (performance) stages.push({
    id: 'performance-lab', title: 'Performance Lab', description: 'Measure and improve order book update latency.',
    exercises: [codingExercise(performance)],
  })
  return {
    id: 'development', title: 'Quant Developer', href: pathHref,
    description: 'Build and optimize the C++ systems behind trading.', stages,
  }
}

export const tradingRoadmap: RoadmapTrack = {
  id: 'trading', title: 'Quant Trader', href: quantTraderHref,
  description: 'Price uncertainty, manage inventory, and quote a market.',
  stages: [
    ...assignTopics(
      tradingTopics,
      traderDrills.map(({ id, title, position, topic }) => ({ slug: id, title, position, topic, href: traderQuestionHref(id) })),
      { id: 'more-trading-practice', title: 'Additional Trading Practice', exercises: [] },
      new Map([[exchangeLabId, [{ slug: exchangeLabId, title: exchangeLabTitle, href: exchangeLabHref }]]]),
    ),
    { id: 'market-making', title: 'Market Making', description: 'Set bids and asks through a full simulated session.',
      exercises: [{ slug: marketMakingId, title: 'Market-Making Simulator', href: marketMakingHref }] },
  ],
}

export function learnerRoadmap(catalog: readonly ProblemSummary[]): RoadmapTrack[] {
  return [developmentRoadmap(catalog), tradingRoadmap]
}

export function roadmapSequence(track: RoadmapTrack) {
  return track.stages.flatMap(stage => stage.exercises.map((exercise, index) =>
    ({ ...exercise, stage: stage.id, page: 1 + Math.floor(index / roadmapPageSize) })))
}

export function roadmapQuestions(track: RoadmapTrack) {
  return roadmapSequence(track).filter(exercise => track.id === 'development' || exercise.position !== undefined)
}
