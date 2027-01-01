import freeQuestions from '../../content/free-questions.json'

export const accessTiers = ['Free', 'Pro'] as const
export const freeQuestionCounts = {
  development: freeQuestions.development.length,
  trading: freeQuestions.trading.length,
}

const free = {
  development: new Set(freeQuestions.development),
  trading: new Set(freeQuestions.trading),
}

export function questionTier(track: keyof typeof free, id: string) {
  const key = track === 'trading' ? id.replace(/^trader:/, '') : id
  return free[track].has(key) ? 'Free' : 'Pro'
}
