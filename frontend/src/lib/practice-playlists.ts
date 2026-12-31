import { learnHref, pathHref } from './learning-path'
import { debuggingIncidents, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug } from './market-data-debugging'
import { marketDataCapstoneHref, marketDataCapstoneSlug } from './market-data-replay'
import type { ProblemSummary } from './problems'
import { marketMakingHref, marketMakingId, quantTraderHref, traderFundamentals, traderQuestionHref } from './quant-trader'

export const marketDataRecoveryId = 'market-data-recovery'
export const marketDataRecoveryPlaylist = {
  title: 'Market Data Recovery',
  href: `${learnHref}/playlists/${marketDataRecoveryId}`,
  role: 'Quant Developer',
  roleHref: pathHref,
  description: 'Detect a gap, rebuild an order book, and fix two production feed failures.',
}

export const tradingFundamentalsPlaylist = {
  title: 'Trading Fundamentals',
  href: learnHref + '/playlists/trading-fundamentals',
  role: 'Quant Trader',
  roleHref: quantTraderHref,
  description: 'Work through odds, expected value, and inventory limits before quoting a simulated market.',
}

const marketDataSteps = [
  { slug: 'market-data-gap', href: '/problems/market-data-gap' },
  { slug: marketDataCapstoneSlug, href: marketDataCapstoneHref },
  { slug: marketDataDebuggingSlug, href: debuggingIncidents[marketDataDebuggingSlug].href },
  { slug: marketDataRecoveryDebuggingSlug, href: debuggingIncidents[marketDataRecoveryDebuggingSlug].href },
]

export function marketDataRecoveryExercises(problems: readonly ProblemSummary[]) {
  return marketDataSteps.flatMap(step => {
    const problem = problems.find(item => item.slug === step.slug)
    return problem ? [{ ...problem, href: recoveryPathHref(step.href), description: problem.summary }] : []
  })
}

export function recoveryPathHref(href: string) {
  return href + '?path=' + marketDataRecoveryId
}

export type PlaylistStep = {
  slug: string; title: string; description: string; href: string; position?: number; track?: 'trading'
}

export const tradingFundamentalsExercises: readonly PlaylistStep[] = [
  ...traderFundamentals.map(({ id, title, topic, position }) => ({
    slug: id, title, description: topic, position, track: 'trading' as const, href: traderQuestionHref(id, '?from=playlist'),
  })),
  {
    slug: marketMakingId, title: 'Market-Making Simulator',
    description: 'Quote through a full market session and review your inventory and P&L.', href: marketMakingHref,
  },
]
