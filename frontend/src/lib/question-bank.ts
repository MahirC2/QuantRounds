import type { ProblemSummary } from './problems'
import { traderDrills } from './quant-trader'

export const traderQuestions = traderDrills.map(({ id, position, title, question, topic, difficulty }) => ({
  id, position, slug: 'trader:' + id, title, summary: question, topic, difficulty, track: 'trading' as const,
}))

export function traderQuestionProgress(solved: ReadonlySet<string>, attempted: ReadonlySet<string>, saved: ReadonlySet<string>) {
  function slugs(ids: ReadonlySet<string>) {
    return new Set(traderQuestions.filter(question => ids.has(question.id)).map(question => question.slug))
  }
  return { solved: slugs(solved), attempted: slugs(attempted), saved: slugs(saved) }
}

export type BankQuestion = (ProblemSummary & { track: 'development' }) | typeof traderQuestions[number]

export function questionBank(problems: readonly ProblemSummary[]): BankQuestion[] {
  const questions = problems.flatMap<BankQuestion>((problem, index) => {
    const development = { ...problem, track: 'development' } as const
    const trading = traderQuestions[index]
    return trading ? [development, trading] : [development]
  })
  return questions.concat(traderQuestions.slice(problems.length))
}
