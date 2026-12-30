import type { ProblemSummary } from './problems'
import { traderModules } from './quant-trader'

export const traderQuestions = traderModules.flatMap(({ title: topic, drills }) =>
  drills.map(({ id, title, question }) => ({
    id, slug: 'trader:' + id, title, summary: question, topic, track: 'trading' as const,
  })),
)

export type BankQuestion = (ProblemSummary & { track: 'development' }) | typeof traderQuestions[number]

export function questionBank(problems: readonly ProblemSummary[]): BankQuestion[] {
  const questions = problems.flatMap<BankQuestion>((problem, index) => {
    const development = { ...problem, track: 'development' } as const
    const trading = traderQuestions[index]
    return trading ? [development, trading] : [development]
  })
  return questions.concat(traderQuestions.slice(problems.length))
}
