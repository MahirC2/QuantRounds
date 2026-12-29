import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assessmentDuration, assessmentProblem, assessmentSlugs, clockLabel, newAttempt, readAttempt, timeRemaining, updateAttempt,
} from '../src/lib/assessment'
import { readBundledProblems } from '../src/lib/problem-source'
import { toProblem } from '../src/lib/problems'

const id = 'a0a424c8-2262-4fb0-92ba-9fdfa2ab9a0d'
const startedAt = 1_800_000_000_000

test('the countdown uses its saved start and closes at the deadline or an early finish', () => {
  const started = newAttempt(id, startedAt)
  const restored = readAttempt(JSON.stringify(started))
  assert.ok(restored)
  assert.equal(clockLabel(timeRemaining(restored, startedAt)), '45:00')
  assert.equal(clockLabel(timeRemaining(restored, startedAt + assessmentDuration - 1)), '00:01')
  assert.equal(clockLabel(timeRemaining(restored, startedAt + assessmentDuration)), '00:00')
  assert.equal(timeRemaining({ ...restored, finishedAt: startedAt + 1000 }, startedAt + 500), 0)
})

test('saved receipts keep each problem’s submitted source separate from its current draft', () => {
  const [slug, other] = assessmentSlugs
  const view = { id, slug, status: 'ACCEPTED', passed: 12, total: 12 }
  const value = JSON.stringify({ ...newAttempt(id, startedAt), answers: {
    [slug]: { draft: 'later draft', submission: { source: 'submitted code', view } },
    [other]: { draft: '', submission: { source: 'wrong problem', view } },
  } })
  const restored = readAttempt(value)
  assert.deepEqual(restored?.answers[slug], { draft: 'later draft', submission: { source: 'submitted code', view } })
  assert.deepEqual(restored?.answers[other], { draft: '', submission: undefined })
  const updated = updateAttempt(value, id, attempt => ({ ...attempt, selected: other }))
  assert.equal(readAttempt(updated)?.selected, other)
  assert.equal(updateAttempt(updated, 'different-round-id', () => assert.fail('An older callback cannot replace a new round')), updated)
  assert.equal(readAttempt('{invalid'), undefined)
})

test('assessment problems expose the starter and public tests without the hint or worked solution', async () => {
  const catalog = (await readBundledProblems()).map(toProblem)
  for (const slug of assessmentSlugs) {
    const existing = catalog.find(problem => problem.slug === slug)
    assert.ok(existing)
    const problem = assessmentProblem(existing, slug)
    assert.ok(problem)
    assert.equal(problem.cases.length, 7)
    assert.equal(problem.starter, existing.starter)
    assert.ok(!('reference' in problem) && !('hint' in problem) && !('explanation' in problem))
  }
})
