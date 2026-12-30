import assert from 'node:assert/strict'
import test from 'node:test'
import { incidentInput, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug, regressionCase, replayIncident } from '../src/lib/market-data-debugging'

test('the first divergence is the late replay copy after the bid has been removed', () => {
  const arrivals = replayIncident(marketDataDebuggingSlug)
  const index = arrivals.findIndex(({ observed, expected }) => observed.size !== expected.size)
  assert.equal(index, 6)
  assert.equal(arrivals[index - 1].observed.size, 0)
  assert.deepEqual(arrivals[index], {
    update: [103, 0, 99, 5], source: 'Replay',
    expected: { lastApplied: 106, buffered: [], size: 0 }, observed: { lastApplied: 106, buffered: [], size: 5 },
  })
})

test('closing the first gap loses buffered updates even before the two applied sequences diverge', () => {
  const arrivals = replayIncident(marketDataRecoveryDebuggingSlug)
  assert.equal(arrivals.length, 6)
  for (const { expected, observed } of arrivals.slice(0, 4)) assert.deepEqual(expected, observed)
  assert.deepEqual(arrivals[4].update, [202, 0, 99, 8])
  assert.deepEqual(arrivals[4].expected, { lastApplied: 203, buffered: [205, 206], size: 8 })
  assert.deepEqual(arrivals[4].observed, { lastApplied: 203, buffered: [], size: 8 })
  assert.deepEqual(arrivals[5].expected, { lastApplied: 206, buffered: [], size: 12 })
  assert.deepEqual(arrivals[5].observed, { lastApplied: 204, buffered: [], size: 8 })
})

test('regression arguments become a C++ call containing only validated numbers', () => {
  const input = incidentInput(marketDataDebuggingSlug)
  const scenario = regressionCase(input, '0')
  assert.equal(scenario.expected, '0')
  assert.match(scenario.expression, /^replayDepth\(101, 106, 0, 99, 99, \{\{101,0,99,8\}/)
  assert.throws(() => regressionCase('101, 106, 0, 99, 99, [[103, 0, 99, 1], [103, 0, 99, 2]]', '0'), /identical/)
  assert.throws(() => regressionCase('101, 106, 0, 99, 99, [[103, 0, "99", 1]]', '0'), /Each delivery/)
  assert.throws(() => regressionCase('101, 106, 0, 100, 99, []', '0'), /price band/)
  assert.throws(() => regressionCase(input, 'NaN'), /integer depth/)
})
