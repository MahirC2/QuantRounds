import assert from 'node:assert/strict'
import test from 'node:test'
import { bookSide, exchangeScenarios, replayLimitOrder } from '../src/lib/exchange-lab'

test('a marketable limit order walks the book and fills at resting prices', () => {
  const scenario = exchangeScenarios[0]
  const replay = replayLimitOrder(scenario.orders, scenario.incoming)
  assert.deepEqual(replay.fills.map(({ orderId, lots, cents }) => [orderId, lots, cents]), [
    ['A', 30, 6701000], ['B', 50, 6701200],
  ])
  assert.equal(replay.averageCents, 6701125)
  assert.equal(scenario.answer(replay), 67011.25)
  const after = bookSide(replay.frames.at(-1)!.book, 'sell')
  assert.deepEqual(after.map(({ id, lots }) => [id, lots]), [['B', 10], ['C', 90]])
  assert.equal(scenario.orders.find(order => order.id === 'B')?.lots, 60)
})

test('arrival breaks ties at the same price even when the snapshot is out of order', () => {
  const scenario = exchangeScenarios[1]
  const replay = replayLimitOrder(scenario.orders.toReversed(), scenario.incoming)
  assert.deepEqual(replay.fills.map(({ orderId, lots }) => [orderId, lots]), [['A', 30], ['B', 30]])
  assert.equal(scenario.answer(replay), 0.3)
  assert.deepEqual(bookSide(replay.frames.at(-1)!.book, 'sell').map(({ id, lots }) => [id, lots]),
    [['B', 15], ['C', 30], ['G', 55]])
})

test('GTC can rest a remainder at the limit, and IOC cancels the same remainder', () => {
  const scenario = exchangeScenarios[2]
  const gtc = replayLimitOrder(scenario.orders, scenario.incoming)
  const ioc = replayLimitOrder(scenario.orders, { ...scenario.incoming, timeInForce: 'IOC' })
  assert.deepEqual(gtc.fills.map(({ orderId, lots }) => [orderId, lots]), [['D', 25], ['E', 40]])
  assert.deepEqual(gtc.fills, ioc.fills)
  assert.equal(ioc.cancelled, 35)
  assert.equal(scenario.answer(gtc), 0.35)
  assert.equal(bookSide(gtc.frames.at(-1)!.book, 'sell')[0]?.cents, 6700400)
  assert.equal(bookSide(ioc.frames.at(-1)!.book, 'sell')[0]?.cents, 6701000)
  assert.equal(ioc.frames.at(-1)?.event?.kind, 'cancel')
  assert.equal(gtc.frames.at(-1)?.event?.kind, 'rest')
})
