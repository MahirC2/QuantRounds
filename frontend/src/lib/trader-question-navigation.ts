import { filterQuery, readFilters, topicsOf } from './problem-filter'
import { tradingFundamentalsPlaylist } from './practice-playlists'
import { traderQuestions } from './question-bank'
import { roadmapQuestionQuery, roadmapView, roadmapViewHref } from './roadmap-navigation'
import { quantTraderHref } from './quant-trader'

export function traderBankQuery(query: string) {
  return query + (query ? '&' : '?') + 'from=bank'
}

export function traderQuestionContext(query: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  const source = params.get('from')
  if (source === 'bank') {
    const filters = readFilters(params, topicsOf(traderQuestions))
    const query = filterQuery(filters)
    return { backHref: '/problems' + query, backLabel: 'Question bank', query: traderBankQuery(query), filters }
  }
  if (source === 'roadmap') {
    const view = roadmapView(params.get('view'))
    return { backHref: roadmapViewHref(view), backLabel: 'Roadmap', query: roadmapQuestionQuery(view) }
  }
  if (source === 'playlist') {
    return { backHref: tradingFundamentalsPlaylist.href, backLabel: 'Trading Fundamentals', query: '?from=playlist' }
  }
  if (source === 'path') {
    return { backHref: quantTraderHref, backLabel: 'Quant Trader Path', query: '?from=path' }
  }
  return { backHref: '/problems?track=trading', backLabel: 'Question bank', query: '' }
}
