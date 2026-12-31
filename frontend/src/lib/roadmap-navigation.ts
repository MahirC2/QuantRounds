export const roadmapHref = '/roadmap'

export function roadmapView(value: unknown) {
  return value === 'list' ? 'list' : 'tree'
}

export function roadmapTrack(value: unknown) {
  return value === 'trading' ? 'trading' : 'development'
}

export function roadmapStage(value: unknown) {
  return typeof value === 'string' && /^[a-z0-9-]{1,64}$/.test(value) ? value : undefined
}

type View = ReturnType<typeof roadmapView>
type Track = ReturnType<typeof roadmapTrack>

function roadmapParams(view: View, track?: Track, stage?: string) {
  const params = new URLSearchParams({ view })
  if (track) params.set('track', track)
  if (stage) params.set('stage', stage)
  return params
}

export function roadmapViewHref(view: View, track?: Track, stage?: string) {
  return roadmapHref + '?' + roadmapParams(view, track, stage)
}

export function roadmapQuestionQuery(view: View, track?: Track, stage?: string) {
  const params = new URLSearchParams({ from: 'roadmap' })
  roadmapParams(view, track, stage).forEach((value, key) => params.set(key, value))
  return '?' + params
}
