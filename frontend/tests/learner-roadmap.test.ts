import assert from 'node:assert/strict'
import test from 'node:test'
import { exchangeLabHref, exchangeLabId } from '../src/lib/exchange-lab'
import { learnerRoadmap, roadmapQuestions, roadmapSequence } from '../src/lib/learner-roadmap'
import { filterProblems, readFilters, topicsOf } from '../src/lib/problem-filter'
import { readBundledProblems } from '../src/lib/problem-source'
import { toSummary } from '../src/lib/problems'
import { questionBank, traderQuestions } from '../src/lib/question-bank'
import { questionNumber } from '../src/lib/question-number'
import { roadmapFlow } from '../src/lib/roadmap-flow'
import { traderQuestionContext } from '../src/lib/trader-question-navigation'

test('the roadmap groups every published C++ challenge and Trading question exactly once', async () => {
  const catalog = (await readBundledProblems()).map(toSummary).filter(problem => problem.slug !== 'market-data-gap')
  const [developer, trader] = learnerRoadmap(catalog)
  const coding = developer.stages.flatMap(stage => stage.exercises)
  assert.deepEqual(coding.map(exercise => exercise.slug).sort(), catalog.map(problem => problem.slug).sort())
  assert.ok(developer.stages.every(stage => stage.id !== 'additional-practice'))
  const concurrency = developer.stages.find(stage => stage.id === 'concurrency')
  assert.deepEqual(concurrency?.exercises.map(exercise => exercise.slug).sort(),
    catalog.filter(problem => problem.topic === 'Concurrency').map(problem => problem.slug).sort())
  const drills = trader.stages.flatMap(stage => stage.exercises)
  assert.equal(drills[0].position, 1)
  assert.deepEqual(drills.filter(exercise => exercise.position !== undefined).map(exercise => exercise.slug).sort(),
    traderQuestions.map(question => question.id).sort())
  assert.equal(trader.stages.find(stage => stage.id === 'order-execution')?.exercises.at(-1)?.position, 2000)
  assert.equal(drills.at(-1)?.slug, 'market-making')
  assert.equal(drills.at(-1)?.position, undefined)
  assert.equal(roadmapQuestions(trader).length, 2000)
  assert.equal(trader.stages.find(stage => stage.id === exchangeLabId)?.exercises[0].href, exchangeLabHref)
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
    ['algorithms', 3, 2],
    ['recovery', 4, 1],
    ['concurrency', 4, 2],
    ['execution-risk', 4, 3],
    ['performance-lab', 5, 2],
  ])
  const withoutRecovery = roadmapFlow({ ...development, stages: development.stages.filter(stage => stage.id !== 'recovery') })
  assert.deepEqual(withoutRecovery.edges.filter(([, to]) => to === 'performance-lab'), [
    ['market-data-networking', 'performance-lab'],
    ['concurrency', 'performance-lab'],
    ['execution-risk', 'performance-lab'],
  ])
  assert.deepEqual(roadmapFlow(trading).nodes.map(({ stage }) => stage.id).sort(), trading.stages.map(stage => stage.id).sort())
  assert.deepEqual(roadmapFlow(trading).edges.filter(([, to]) => to === 'market-making'), [
    ['order-execution', 'market-making'],
    ['rates-and-fx', 'market-making'],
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

test('roadmap links follow the exercise topic and page across transitions', () => {
  const [, trading] = learnerRoadmap([])
  const drills = roadmapSequence(trading)
  const nextPage = drills.findIndex(drill => drill.stage === 'probability' && drill.page === 2)
  assert.equal(nextPage, 20)
  const current = traderQuestionContext({ from: 'roadmap', view: 'tree', track: 'trading', stage: 'probability' }, drills[nextPage - 1].slug)
  const after = traderQuestionContext({ from: 'roadmap', view: 'tree' }, drills[nextPage].slug)
  assert.equal(current.roadmap?.next, drills[nextPage].href + '?from=roadmap&view=tree&track=trading&stage=probability&page=2')
  assert.equal(after.backHref, '/roadmap?view=tree&track=trading&stage=probability&page=2')
  const expectedValueStart = drills.findIndex(drill => drill.stage === 'expected-value')
  const beforeExpectedValue = traderQuestionContext({ from: 'roadmap', view: 'tree' }, drills[expectedValueStart - 1].slug)
  assert.equal(beforeExpectedValue.roadmap?.next, drills[expectedValueStart].href + '?from=roadmap&view=tree&track=trading&stage=expected-value')
  assert.equal(after.roadmap?.total, 2000)
})
