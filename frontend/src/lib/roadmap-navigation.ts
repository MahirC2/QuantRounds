export const roadmapHref = '/roadmap'
export const roadmapPageSize = 20

export function roadmapView(value: unknown) {
  return value === 'list' ? 'list' : 'tree'
}

export function roadmapTrack(value: unknown) {
  return value === 'trading' ? 'trading' : 'development'
}

export function roadmapStage(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value) ? value : undefined
}

export function roadmapPage(value: string | null) {
  const page = value && /^\d+$/.test(value) ? Number(value) : 1
  return Number.isSafeInteger(page) && page > 0 ? page : 1
}

type View = ReturnType<typeof roadmapView>
type Track = ReturnType<typeof roadmapTrack>

function roadmapParams(view: View, track?: Track, stage?: string, page = 1) {
  const params = new URLSearchParams({ view })
  if (track) params.set('track', track)
  if (stage) params.set('stage', stage)
  if (page > 1) params.set('page', String(page))
  return params
}

export function roadmapViewHref(view: View, track?: Track, stage?: string, page?: number) {
  return roadmapHref + '?' + roadmapParams(view, track, stage, page)
}

export function roadmapQuestionQuery(view: View, track?: Track, stage?: string, page?: number) {
  const params = new URLSearchParams({ from: 'roadmap' })
  roadmapParams(view, track, stage, page).forEach((value, key) => params.set(key, value))
  return '?' + params
}
