import assert from 'node:assert/strict'
import test from 'node:test'
import { learnerRoadmap } from '../src/lib/learner-roadmap'
import { filterProblems, readFilters, topicsOf } from '../src/lib/problem-filter'
import { readBundledProblems } from '../src/lib/problem-source'
import { toSummary } from '../src/lib/problems'
import { questionBank } from '../src/lib/question-bank'
import { questionNumber } from '../src/lib/question-number'
import { roadmapFlow } from '../src/lib/roadmap-flow'
import { traderQuestionContext } from '../src/lib/trader-question-navigation'

test('the roadmap lists every published C++ question once and includes the trading simulator', async () => {
  const catalog = (await readBundledProblems()).map(toSummary).filter(problem => problem.slug !== 'market-data-gap')
  const [developer, trader] = learnerRoadmap(catalog)
  const coding = developer.stages.flatMap(stage => stage.exercises)
  assert.deepEqual(coding.map(exercise => exercise.slug).sort(), catalog.map(problem => problem.slug).sort())
  const drills = trader.stages.flatMap(stage => stage.exercises)
  assert.equal(drills[0].position, 1)
  assert.equal(drills.at(-1)?.slug, 'market-making')
  assert.equal(drills.at(-1)?.position, undefined)
})

test('stable numbers are searchable regardless of list order or missing publications', async () => {
  const coding = (await readBundledProblems()).map(toSummary).slice(1).reverse()
  const questions = questionBank(coding)
  const progress = { saved: new Set<string>(), solved: new Set<string>() }
  for (const [query, slug, number] of [['d2', 'tightest-spread', 'D-002'], ['T-001', 'trader:without-replacement', 'T-001']]) {
    const filters = readFilters(new URLSearchParams({ q: query, sort: 'Title' }), topicsOf(questions))
    const [match, extra] = filterProblems(questions, filters, progress)
    assert.equal(extra, undefined)
    assert.equal(match.slug, slug)
    assert.equal(questionNumber(match.track, match.position), number)
  }
  assert.equal(coding.find(problem => problem.slug === 'tightest-spread')?.position, 2)
})

test('the flowchart splits and rejoins tracks and connects around unpublished stages', async () => {
  const catalog = (await readBundledProblems()).map(toSummary)
  const [development, trading] = learnerRoadmap(catalog)
  const devFlow = roadmapFlow(development)
  assert.deepEqual(devFlow.nodes.map(({ stage, row, column }) => [stage.id, row, column]), [
    ['cpp-performance', 1, 2],
    ['market-data-networking', 2, 1],
    ['exchange-mechanics', 2, 3],
    ['recovery', 3, 1],
    ['performance-lab', 4, 2],
    ['additional-practice', 5, 2],
  ])
  const withoutRecovery = roadmapFlow({ ...development, stages: development.stages.filter(stage => stage.id !== 'recovery') })
  assert.deepEqual(withoutRecovery.edges.filter(([, to]) => to === 'performance-lab'), [
    ['market-data-networking', 'performance-lab'],
    ['exchange-mechanics', 'performance-lab'],
  ])
  assert.deepEqual(roadmapFlow(trading).edges.filter(([, to]) => to === 'market-making'), [
    ['expected-value', 'market-making'],
    ['inventory-risk', 'market-making'],
  ])
})

test('trading questions preserve the selected roadmap track and topic', () => {
  const context = traderQuestionContext({ from: 'roadmap', view: 'tree', track: 'trading', stage: 'expected-value' })
  assert.equal(context.backHref, '/roadmap?view=tree&track=trading&stage=expected-value')
  assert.equal(context.query, '?from=roadmap&view=tree&track=trading&stage=expected-value')
  const list = traderQuestionContext({ from: 'roadmap', view: 'list', track: 'trading', stage: 'expected-value' })
  assert.equal(list.backHref, '/roadmap?view=list&track=trading&stage=expected-value')
  assert.equal(traderQuestionContext({ from: 'roadmap' }).backHref, '/roadmap?view=list')
})
