export type TraderGrade = { verdict: 'correct'; firstCorrectAt: string }
  | { verdict: 'incorrect' | 'invalid'; firstCorrectAt: null }

export function traderGrade(value: unknown): TraderGrade | undefined {
  if (!value || typeof value !== 'object') return
  const { verdict, firstCorrectAt } = value as TraderGrade
  if (verdict === 'correct' && typeof firstCorrectAt === 'string' && Number.isFinite(Date.parse(firstCorrectAt))) {
    return { verdict, firstCorrectAt }
  }
  if ((verdict === 'incorrect' || verdict === 'invalid') && firstCorrectAt === null) {
    return { verdict, firstCorrectAt }
  }
}
