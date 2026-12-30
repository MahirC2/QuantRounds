import assert from 'node:assert/strict'
import test from 'node:test'
import { incidentInput, regressionCase, replayIncident } from '../src/lib/market-data-debugging'

test('the first divergence is the late replay copy after the bid has been removed', () => {
  const arrivals = replayIncident()
  const index = arrivals.findIndex(({ observedSize, expectedSize }) => observedSize !== expectedSize)
  assert.equal(index, 6)
  assert.equal(arrivals[index - 1].observedSize, 0)
  assert.deepEqual(arrivals[index], {
    update: [103, 0, 99, 5], source: 'Replay', lastApplied: 106, expectedSize: 0, observedSize: 5,
  })
})

test('regression arguments become a C++ call containing only validated numbers', () => {
  const scenario = regressionCase(incidentInput, '0')
  assert.equal(scenario.expected, '0')
  assert.match(scenario.expression, /^replayDepth\(101, 106, 0, 99, 99, \{\{101,0,99,8\}/)
  assert.throws(() => regressionCase('101, 106, 0, 99, 99, [[103, 0, 99, 1], [103, 0, 99, 2]]', '0'), /identical/)
  assert.throws(() => regressionCase('101, 106, 0, 99, 99, [[103, 0, "99", 1]]', '0'), /Each delivery/)
  assert.throws(() => regressionCase('101, 106, 0, 100, 99, []', '0'), /price band/)
  assert.throws(() => regressionCase(incidentInput, 'NaN'), /integer depth/)
})
