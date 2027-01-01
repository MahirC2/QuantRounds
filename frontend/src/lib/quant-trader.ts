import type { ProblemSummary } from './problems'
import { tradingPractice } from './trading-practice'
import generatedCatalog from '../../content/trading-catalog.json'

export const quantTraderHref = '/learn/quant-trader'
export const marketMakingHref = quantTraderHref + '/market-making'
export const marketMakingId = 'market-making'

export function traderQuestionHref(id: string, query = '') {
  return quantTraderHref + '/questions/' + id + query
}

export type TraderDrill = {
  id: string
  position: number
  title: string
  question: string
  difficulty: ProblemSummary['difficulty']
  unit: string
  hint: string
  explanation: string
}

export const traderModules = [
  {
    id: 'probability',
    title: 'Probability',
    lesson: 'Check whether events are independent before combining their probabilities.',
    drills: [
      {
        id: 'without-replacement', position: 1, title: 'Two buys in a row', difficulty: 'Easy', unit: '%',
        question: 'Five orders contain three buys and two sells. Draw two without replacement. What is the probability both are buys?',
        hint: 'After drawing a buy, two buys remain among four orders.',
        explanation: 'Multiply 3/5 by 2/4 to get 0.30, or 30%. The first draw changes the second probability.',
      },
      {
        id: 'at-least-one', position: 2, title: 'At least one fill', difficulty: 'Easy', unit: '%',
        question: 'Your quote has a 40% chance of filling in each of two independent rounds. What is the probability it fills in at least one round?',
        hint: 'Find the probability that neither round fills first.',
        explanation: 'The chance of no fills is 0.60 × 0.60 = 0.36. Its complement is 0.64, or 64%.',
      },
    ],
  },
  {
    id: 'expected-value',
    title: 'Expected value',
    lesson: 'Weight each signed outcome by its probability and account for costs.',
    drills: [
      {
        id: 'cost-adjusted', position: 3, title: 'A trade after costs', difficulty: 'Medium', unit: '$',
        question: 'A trade makes $4 in 60% of cases and loses $3 otherwise. It costs $0.20 either way. What is its expected net profit per trade?',
        hint: 'Use −$3 for the losing outcome, then deduct the fixed cost once.',
        explanation: '0.60 × $4 + 0.40 × (−$3) − $0.20 = $1.00 per trade.',
      },
      {
        id: 'value-of-a-fill', position: 4, title: 'Value of a fill', difficulty: 'Medium', unit: '¢',
        question: 'You buy one share at $99.96. The next mid is $100.02 with 70% probability and $99.86 otherwise. What is the expected mark-to-market P&L?',
        hint: 'The two outcomes are +6¢ and −10¢ per share.',
        explanation: '0.70 × 6 + 0.30 × (−10) = 1.2¢. A positive expectation still includes a losing outcome.',
      },
    ],
  },
  {
    id: 'inventory-risk',
    title: 'Inventory risk',
    lesson: 'Size each side for the exposure you would have if that side filled on its own.',
    drills: [
      {
        id: 'order-capacity', position: 5, title: 'Room on the bid', difficulty: 'Easy', unit: 'shares',
        question: 'You are long 7 shares and may hold at most 12. You also have an ask for 4 shares. What is the largest bid you can safely post?',
        hint: 'Consider your bid filling before anything happens to the ask.',
        explanation: 'You can add at most 12 − 7 = 5 shares. The open ask only reduces inventory if it fills.',
      },
      {
        id: 'short-exposure', position: 6, title: 'Mark a short position', difficulty: 'Medium', unit: '¢',
        question: 'You are short 9 shares. The mid rises by 4¢ with no new trades. What is the change in your mark-to-market P&L?',
        hint: 'A short position has negative inventory, so a higher mark hurts it.',
        explanation: 'Multiply −9 shares by +4¢ to get −36¢. Cash stays fixed while the liability becomes more expensive.',
      },
    ],
  },
] satisfies { id: string; title: string; lesson: string; drills: TraderDrill[] }[]

export const traderFundamentals = traderModules.flatMap(({ title: topic, drills }) =>
  drills.map(drill => ({ ...drill, topic })),
)
export type TraderSummary = Omit<TraderDrill, 'question' | 'hint' | 'explanation'> & { topic: string; summary: string }

export const originalTraderDrills = [...traderFundamentals, ...tradingPractice]
export const traderDrills: TraderSummary[] = [
  ...originalTraderDrills.map(({ id, position, title, topic, difficulty, unit, question }) => ({
    id, position, title, topic, difficulty, unit, summary: question,
  })),
  ...generatedCatalog as TraderSummary[],
]

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/

export function checkTraderAnswer(input: string, answer: number, unit?: string) {
  const raw = input.trim().replaceAll('−', '-')
  const explicitPercent = unit === '%' && raw.endsWith('%')
  const parts = (explicitPercent ? raw.slice(0, -1) : raw).split('/').map(part => part.trim())
  if (parts.length > 2 || !parts.every(part => decimal.test(part))) return 'invalid'

  const [numerator, denominator = 1] = parts.map(Number)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return 'invalid'
  const scale = unit === '%' && parts.length === 2 && !explicitPercent ? 100 : 1
  const value = (numerator / denominator) * scale
  if (!Number.isFinite(value)) return 'invalid'
  const tolerance = answer === 0 ? 1e-9 : Math.min(1e-9, Math.abs(answer) * 1e-6)
  return Math.abs(value - answer) < tolerance ? 'correct' : 'incorrect'
}
