import { exchangeLabId } from './exchange-lab'
import type { RoadmapTrack } from './learner-roadmap'

type Placement = readonly [id: string, column: number, row: number]
type Edge = readonly [from: string, to: string]

const development: readonly Placement[] = [
  ['cpp-performance', 2, 1],
  ['market-data-networking', 1, 2],
  ['exchange-mechanics', 3, 2],
  ['algorithms', 2, 3],
  ['recovery', 1, 4],
  ['concurrency', 2, 4],
  ['execution-risk', 3, 4],
  ['performance-lab', 2, 5],
  ['additional-practice', 2, 6],
]

const developmentEdges: readonly Edge[] = [
  ['cpp-performance', 'market-data-networking'],
  ['cpp-performance', 'exchange-mechanics'],
  ['cpp-performance', 'algorithms'],
  ['market-data-networking', 'recovery'],
  ['algorithms', 'concurrency'],
  ['exchange-mechanics', 'execution-risk'],
  ['recovery', 'performance-lab'],
  ['concurrency', 'performance-lab'],
  ['execution-risk', 'performance-lab'],
  ['performance-lab', 'additional-practice'],
]

const trading: readonly Placement[] = [
  ['probability', 2, 1],
  ['expected-value', 1, 2],
  ['statistics', 3, 2],
  ['market-microstructure', 1, 3],
  ['inventory-risk', 3, 3],
  [exchangeLabId, 1, 4],
  ['derivatives', 3, 4],
  ['order-execution', 1, 5],
  ['rates-and-fx', 3, 5],
  ['more-trading-practice', 2, 6],
  ['market-making', 2, 7],
]

const tradingEdges: readonly Edge[] = [
  ['probability', 'expected-value'],
  ['probability', 'statistics'],
  ['expected-value', 'market-microstructure'],
  ['statistics', 'inventory-risk'],
  ['market-microstructure', exchangeLabId],
  [exchangeLabId, 'order-execution'],
  ['inventory-risk', 'derivatives'],
  ['derivatives', 'rates-and-fx'],
  ['order-execution', 'more-trading-practice'],
  ['rates-and-fx', 'more-trading-practice'],
  ['more-trading-practice', 'market-making'],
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
