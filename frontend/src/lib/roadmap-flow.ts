import type { RoadmapTrack } from './learner-roadmap'

type Placement = readonly [id: string, column: number, row: number]
type Edge = readonly [from: string, to: string]

const development: readonly Placement[] = [
  ['cpp-performance', 2, 1],
  ['market-data-networking', 1, 2],
  ['exchange-mechanics', 3, 2],
  ['recovery', 1, 3],
  ['performance-lab', 2, 4],
  ['additional-practice', 2, 5],
]

const developmentEdges: readonly Edge[] = [
  ['cpp-performance', 'market-data-networking'],
  ['cpp-performance', 'exchange-mechanics'],
  ['market-data-networking', 'recovery'],
  ['recovery', 'performance-lab'],
  ['exchange-mechanics', 'performance-lab'],
  ['performance-lab', 'additional-practice'],
]

const trading: readonly Placement[] = [
  ['probability', 2, 1],
  ['expected-value', 1, 2],
  ['inventory-risk', 3, 2],
  ['market-making', 2, 3],
]

const tradingEdges: readonly Edge[] = [
  ['probability', 'expected-value'],
  ['probability', 'inventory-risk'],
  ['expected-value', 'market-making'],
  ['inventory-risk', 'market-making'],
]

export function roadmapFlow(track: RoadmapTrack) {
  const isTrading = track.id === 'trading'
  const placement = isTrading ? trading : development
  const connections = isTrading ? tradingEdges : developmentEdges
  const stages = new Map(track.stages.map(stage => [stage.id, stage]))
  const rows = [...new Set(placement.filter(([id]) => stages.has(id)).map(([, , row]) => row))]
  const nodes = placement.flatMap(([id, column, row]) => {
    const stage = stages.get(id)
    return stage ? [{ stage, column, row: rows.indexOf(row) + 1 }] : []
  })

  // Keep routes connected when a stage has no published exercises.
  function preceding(id: string): string[] {
    return connections.filter(([, to]) => to === id)
      .flatMap(([from]) => stages.has(from) ? [from] : preceding(from))
  }

  return {
    nodes,
    edges: nodes.flatMap(({ stage }) => [...new Set(preceding(stage.id))].map(from => [from, stage.id] as const)),
  }
}
