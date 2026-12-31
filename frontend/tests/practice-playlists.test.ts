import assert from 'node:assert/strict'
import test from 'node:test'
import { exerciseProgress, learnHref, pathHref } from '../src/lib/learning-path'
import { marketDataRecoveryExercises, tradingFundamentalsExercises } from '../src/lib/practice-playlists'
import type { ProblemSummary } from '../src/lib/problems'
import { marketMakingHref, marketMakingId, traderQuestionHref } from '../src/lib/quant-trader'
import { traderQuestionContext } from '../src/lib/trader-question-navigation'

const summary = (slug: string): ProblemSummary => ({ slug, title: slug, summary: slug, difficulty: 'Easy', topic: 'Market Data', caseCount: 7 })

test('the published market data playlist follows the curriculum and links to interactive steps', () => {
  const exercises = marketDataRecoveryExercises([
    summary('market-data-recovery-debugging'), summary('market-data-capstone'), summary('market-data-gap'), summary('packet-batching'),
  ])
  assert.deepEqual(exercises.map(({ slug, href }) => [slug, href]), [
    ['market-data-gap', '/problems/market-data-gap?path=market-data-recovery'],
    ['market-data-capstone', '/learn/market-data-capstone?path=market-data-recovery'],
    ['market-data-recovery-debugging', '/learn/market-data-debugging/recovery?path=market-data-recovery'],
  ])
  const progress = exerciseProgress(exercises, new Set(['market-data-gap', 'market-data-debugging', 'market-data-recovery-debugging']))
  assert.equal(progress.total, 3)
  assert.equal(progress.solved, 2)
  assert.equal(progress.next?.slug, 'market-data-capstone')
  assert.equal(learnHref, '/learn')
  assert.equal(pathHref, '/learn/quant-developer')
})

test('existing drill answers advance the trader playlist and a finished market session completes it', () => {
  const exercises = tradingFundamentalsExercises
  assert.equal(exercises.length, 7)
  assert.equal(exercises[0].href, '/learn/quant-trader/questions/without-replacement?from=playlist')
  assert.equal(exercises.at(-1)?.href, marketMakingHref)
  const completed = new Set(exercises.slice(0, -1).map(({ slug }) => slug))
  assert.equal(exerciseProgress(exercises, completed).next?.slug, marketMakingId)
  completed.add(marketMakingId)
  assert.deepEqual(exerciseProgress(exercises, completed), { total: 7, solved: 7, next: undefined })
})

test('question navigation preserves bank filters and returns to its entry point', () => {
  const bank = traderQuestionContext({
    from: 'bank', track: 'trading', topic: 'Probability', q: 'order flow', difficulty: 'Easy', status: 'Unsolved', sort: 'Difficulty',
  })
  assert.equal(bank.backHref, '/problems?track=trading&q=order+flow&topic=Probability&difficulty=Easy&status=Unsolved&sort=Difficulty')
  assert.equal(traderQuestionHref('at-least-one', bank.query),
    '/learn/quant-trader/questions/at-least-one?track=trading&q=order+flow&topic=Probability&difficulty=Easy&status=Unsolved&sort=Difficulty&from=bank')
  assert.equal(traderQuestionContext({ from: 'playlist' }).backHref, '/learn/playlists/trading-fundamentals')
  assert.equal(traderQuestionContext({ from: 'path' }).backHref, '/learn/quant-trader')
  assert.equal(traderQuestionContext({ from: '//example.com' }).backHref, '/problems?track=trading')
})
