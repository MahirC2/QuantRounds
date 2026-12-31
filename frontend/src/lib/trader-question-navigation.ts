import { filterQuery, readFilters, topicsOf } from './problem-filter'
import { roadmapSequence, tradingRoadmap } from './learner-roadmap'
import { tradingFundamentalsPlaylist } from './practice-playlists'
import { traderQuestions } from './question-bank'
import { roadmapPage, roadmapQuestionQuery, roadmapStage, roadmapTrack, roadmapView, roadmapViewHref } from './roadmap-navigation'
import { quantTraderHref } from './quant-trader'

export function traderBankQuery(query: string) {
  return query + (query ? '&' : '?') + 'from=bank'
}

const roadmapDrills = roadmapSequence(tradingRoadmap).filter(exercise => exercise.position !== undefined)

export function traderQuestionContext(query: Record<string, string | string[] | undefined>, id?: string) {
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  const source = params.get('from')
  if (source === 'bank') {
    const filters = readFilters(params, topicsOf(traderQuestions))
    const query = filterQuery(filters)
    return { backHref: '/problems' + query, backLabel: 'Question bank', query: traderBankQuery(query), filters }
  }
  if (source === 'roadmap') {
    const view = roadmapView(params.get('view') ?? 'list')
    const index = roadmapDrills.findIndex(exercise => exercise.slug === id)
    const current = roadmapDrills[index]
    const track = current ? 'trading' : params.has('track') ? roadmapTrack(params.get('track')) : undefined
    const stage = current?.stage ?? roadmapStage(params.get('stage'))
    const page = current?.page ?? roadmapPage(params.get('page'))
    function exerciseHref(exercise: (typeof roadmapDrills)[number] | undefined) {
      return exercise && exercise.href + roadmapQuestionQuery(view, 'trading', exercise.stage, exercise.page)
    }
    return {
      backHref: roadmapViewHref(view, track, stage, page), backLabel: 'Roadmap',
      query: roadmapQuestionQuery(view, track, stage, page),
      roadmap: current ? {
        index,
        total: roadmapDrills.length,
        previous: exerciseHref(roadmapDrills[index - 1]),
        next: exerciseHref(roadmapDrills[index + 1]),
        simulatorQuery: roadmapQuestionQuery(view, 'trading', 'market-making'),
      } : undefined,
    }
  }
  if (source === 'playlist') {
    return { backHref: tradingFundamentalsPlaylist.href, backLabel: 'Trading Fundamentals', query: '?from=playlist', fundamentals: true }
  }
  if (source === 'path') {
    return { backHref: quantTraderHref, backLabel: 'Quant Trader Path', query: '?from=path', fundamentals: true }
  }
  return { backHref: '/problems?track=trading', backLabel: 'Question bank', query: '' }
}
