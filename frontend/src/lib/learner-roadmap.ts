import { pathHref, pathModules } from './learning-path'
import { orderBookPerformanceSlug } from './performance-lab'
import type { ProblemSummary } from './problems'
import { marketDataRecoveryExercises } from './practice-playlists'
import { marketMakingHref, marketMakingId, quantTraderHref, traderModules, traderQuestionHref } from './quant-trader'

type RoadmapExercise = { slug: string; title: string; href: string; position?: number }
export type RoadmapStage = { id: string; title: string; description?: string; exercises: RoadmapExercise[] }
export type RoadmapTrack = {
  id: 'development' | 'trading'
  title: string
  description: string
  href: string
  stages: RoadmapStage[]
}

export function learnerRoadmap(catalog: readonly ProblemSummary[]): RoadmapTrack[] {
  const codingExercise = ({ slug, title, position }: ProblemSummary): RoadmapExercise =>
    ({ slug, title, position, href: '/problems/' + slug })
  const modules = pathModules(catalog)
  const core = new Set(modules.flatMap(module => module.problems.map(problem => problem.slug)))
  const recovery = marketDataRecoveryExercises(catalog).filter(exercise => !core.has(exercise.slug))
  const performance = catalog.find(exercise => exercise.slug === orderBookPerformanceSlug)
  const assigned = new Set([...core, ...recovery.map(item => item.slug), orderBookPerformanceSlug])
  const development: RoadmapStage[] = [
    ...modules.map(({ id, title, lesson, problems }) => ({
      id, title, description: lesson.title, exercises: problems.map(codingExercise),
    })),
    { id: 'recovery', title: 'Market Data Recovery', description: 'Recover feeds and debug production incidents.', exercises: recovery.map(codingExercise) },
    { id: 'performance-lab', title: 'Performance Lab', description: 'Measure and improve order book update latency.',
      exercises: performance ? [codingExercise(performance)] : [] },
    { id: 'additional-practice', title: 'Additional C++ Practice',
      exercises: catalog.filter(problem => !assigned.has(problem.slug)).map(codingExercise) },
  ]
  return [
    {
      id: 'development', title: 'Quant Developer', href: pathHref,
      description: 'Build and optimize the C++ systems behind trading.',
      stages: development.filter(stage => stage.exercises.length > 0),
    },
    {
      id: 'trading', title: 'Quant Trader', href: quantTraderHref,
      description: 'Price uncertainty, manage inventory, and quote a market.',
      stages: [
        ...traderModules.map(({ id, title, lesson, drills }) => ({
          id, title, description: lesson, exercises: drills.map(({ id, title, position }) =>
            ({ slug: id, title, position, href: traderQuestionHref(id) })),
        })),
        { id: 'market-making', title: 'Market Making', description: 'Set bids and asks through a full simulated session.',
          exercises: [{ slug: marketMakingId, title: 'Market-Making Simulator', href: marketMakingHref }] },
      ],
    },
  ]
}
