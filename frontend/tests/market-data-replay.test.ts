import assert from 'node:assert/strict'
import test from 'node:test'
import {
  liveTape, marketDataCapstoneSlug, priceBandDepth, replayCheckpoint, requestReplay, startReplay, stepLive,
} from '../src/lib/market-data-replay'
import { readBundledProblems } from '../src/lib/problem-source'

test('a gap freezes the book until replay releases the contiguous messages', () => {
  const initial = startReplay()
  assert.equal(requestReplay(initial), initial)
  const two = stepLive(stepLive(initial))
  const gap = stepLive(stepLive(two))
  assert.equal(gap.nextSequence, 103)
  assert.deepEqual([...gap.pending.keys()], [104, 105])
  assert.equal(gap.book, two.book)

  const next = stepLive(gap)
  assert.equal(next.log.at(-1)?.disposition, 'Duplicate')
  assert.deepEqual([...next.pending.keys()], [104, 105])
  const recovered = requestReplay(next)
  assert.deepEqual(recovered.log.slice(-3).map(entry => [entry.update[0], entry.source]), [
    [103, 'Replay'], [104, 'Buffer'], [105, 'Buffer'],
  ])
  assert.equal(recovered.nextSequence, 106)
  assert.deepEqual([...recovered.book[0]].sort(), [[100, 12], [99, 5]])
  assert.equal(recovered.book[1].get(101), 9)
  assert.equal(two.book[0].get(99), 8)
})

test('both recovered gaps yield the same tape and depth query as the public C++ case', async () => {
  const delivered = liveTape.reduce(state => stepLive(state), startReplay())
  assert.equal(stepLive(delivered), delivered)
  const first = requestReplay(delivered)
  assert.equal(first.nextSequence, 107)
  assert.deepEqual([...first.pending.keys()], [108, 109, 110])

  const finished = requestReplay(first)
  assert.equal(finished.nextSequence, replayCheckpoint + 1)
  assert.equal(finished.pending.size, 0)
  assert.equal(finished.book[0].has(99), false)
  assert.equal(finished.book[1].has(102), false)
  assert.deepEqual([...finished.book[0]], [[100, 12], [98, 14]])
  assert.deepEqual([...finished.book[1]], [[101, 4], [103, 4]])
  assert.equal(requestReplay(finished), finished)

  const problem = (await readBundledProblems()).find(problem => problem.slug === marketDataCapstoneSlug)
  assert.ok(problem)
  const [firstSeq, checkpoint, side, low, high, deliveries] = JSON.parse('[' + problem.cases[0].input + ']')
  assert.equal(firstSeq, startReplay().nextSequence)
  assert.equal(checkpoint, replayCheckpoint)
  const replies = finished.log.filter(entry => entry.source === 'Replay').map(entry => entry.update)
  assert.deepEqual(deliveries, [...liveTape, ...replies])
  assert.equal(priceBandDepth(finished.book[side as 0 | 1], low, high), Number(problem.cases[0].expected))
})
