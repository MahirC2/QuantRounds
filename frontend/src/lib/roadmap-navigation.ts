export const roadmapHref = '/roadmap'

export function roadmapView(value: unknown) {
  return value === 'tree' ? 'tree' : 'list'
}

export function roadmapViewHref(view: ReturnType<typeof roadmapView>) {
  return roadmapHref + (view === 'tree' ? '?view=tree' : '')
}

export function roadmapQuestionQuery(view: ReturnType<typeof roadmapView>) {
  return '?from=roadmap' + (view === 'tree' ? '&view=tree' : '')
}
