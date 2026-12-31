import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceMarket, marketPnl, marketRounds, marketView, startMarketSession, type MarketSession, type Quote } from '../src/lib/market-making'
import { checkTraderAnswer, traderDrills } from '../src/lib/quant-trader'
import tradingAnswers from '../content/trading-answers.json'

test('each published Trading question has a grading key in the displayed unit', () => {
  assert.deepEqual(Object.keys(tradingAnswers).sort(), traderDrills.map(drill => drill.id).sort())
  assert.equal(traderDrills.length, 2000)
  assert.deepEqual(traderDrills.map(drill => drill.position), Array.from({ length: 2000 }, (_, index) => index + 1))
  const decimal = new Intl.NumberFormat('en-US', { useGrouping: false, maximumSignificantDigits: 21 })
  for (const drill of traderDrills) {
    const key = tradingAnswers[drill.id as keyof typeof tradingAnswers]
    assert.equal(key.unit, drill.unit)
    assert.equal(checkTraderAnswer(decimal.format(key.answer), key.answer, key.unit), 'correct')
    if (key.answer !== 0) assert.equal(checkTraderAnswer('0', key.answer, key.unit), 'incorrect')
  }
})

const sitOut: Quote = { bidOffset: 0, askOffset: 0, bidSize: 0, askSize: 0 }
const atTouch: Quote = { bidOffset: -2, askOffset: 2, bidSize: 3, askSize: 3 }

function step(session: MarketSession, quote = sitOut) {
  const next = advanceMarket(session, quote)
  if ('error' in next) assert.fail(next.error)
  return next.session
}

test('better prices fill first and outside depth at the same price has queue priority', () => {
  const opening = startMarketSession()
  const joined = step(opening, atTouch)
  const improved = step(opening, { ...atTouch, askOffset: 1 })
  const behind = step(opening, { ...atTouch, askOffset: 3 })
  assert.deepEqual(joined.turns[0].fill, { side: 'Sell', price: 10_002, size: 1 })
  assert.equal(joined.turns[0].depthAhead, 6)
  assert.equal(joined.inventory, -1)
  assert.equal(joined.cash, 10_002)
  assert.equal(marketPnl(joined), 1)
  assert.deepEqual(improved.turns[0].fill, { side: 'Sell', price: 10_001, size: 3 })
  assert.equal(behind.turns[0].depthAhead, 15)
  assert.equal(behind.turns[0].fill, null)
  assert.equal(opening.turns.length, 0)
})

test('market regimes affect the spread and a sell-off can make a passive bid lose money', () => {
  let session = startMarketSession()
  for (let i = 0; i < 5; i++) session = step(session)
  assert.equal(marketView(session).regime, 'Sell pressure')
  assert.equal(marketView(session).bids[0].price, 9996)
  session = step(session, atTouch)
  assert.deepEqual(session.turns[5].fill, { side: 'Buy', price: 9998, size: 3 })
  assert.equal(session.inventory, 3)
  assert.equal(marketPnl(session), -6)
  assert.equal(session.drawdown, 6)
  for (let i = 0; i < 4; i++) session = step(session)
  assert.equal(marketView(session).regime, 'Rebound')
})

test('rejects invalid, crossing, and oversized quotes before market flow is revealed', () => {
  const opening = startMarketSession()
  assert.deepEqual(advanceMarket(opening, { ...atTouch, bidSize: 0.1 }), { error: 'Enter a whole number from 0 to 8 for each size.' })
  assert.deepEqual(advanceMarket(opening, { ...atTouch, bidOffset: 2 }), {
    error: 'Keep each quote passive. The bid must be below the best market ask and the ask above the best market bid.',
  })
  assert.deepEqual(advanceMarket(opening, { ...atTouch, bidOffset: 1, askOffset: 1 }), { error: 'Set your bid below your ask.' })
  assert.deepEqual(advanceMarket({ ...opening, inventory: 11 }, atTouch), {
    error: 'Your bid could exceed the inventory limit. Maximum bid size for this round is 1.',
  })
  assert.deepEqual(advanceMarket({ ...opening, inventory: -12 }, atTouch), {
    error: 'Your ask could exceed the inventory limit. Maximum ask size for this round is 0.',
  })
  assert.equal(step(opening, { ...sitOut, bidOffset: NaN, askOffset: NaN }).turns[0].fill, null)
})

test('a repeatable tape closes residual inventory at real ladder depth and records net P&L', () => {
  const makeRun = () => {
    let session = step(startMarketSession(), { ...sitOut, askOffset: 1, askSize: 8 })
    for (let i = 1; i < marketRounds; i++) session = step(session)
    return session
  }
  const closed = makeRun()
  assert.deepEqual(makeRun(), closed)
  assert.equal(closed.inventory, 0)
  assert.equal(closed.peakInventory, 7)
  assert.equal(closed.turns.at(-1)?.pnl, 35)
  assert.deepEqual(closed.settlement, { inventory: -7, cost: 24 })
  assert.equal(marketPnl(closed), 11)
  assert.deepEqual(advanceMarket(closed, sitOut), { error: 'This session is complete.' })
})

test('drill answers handle decimals and signed values and reject non-numeric input', () => {
  assert.equal(checkTraderAnswer(' 1.20 ', 1.2), 'correct')
  assert.equal(checkTraderAnswer('−36', -36), 'correct')
  assert.equal(checkTraderAnswer('6', 5), 'incorrect')
  assert.equal(checkTraderAnswer(' 3 / 10 ', 30, '%'), 'correct')
  assert.equal(checkTraderAnswer('30%', 30, '%'), 'correct')
  assert.equal(checkTraderAnswer('0.3', 30, '%'), 'incorrect')
  assert.equal(checkTraderAnswer('−72/2', -36, '¢'), 'correct')
  assert.equal(checkTraderAnswer('1/0', 30, '%'), 'invalid')
  assert.equal(checkTraderAnswer('1/2/3', 30, '%'), 'invalid')
  assert.equal(checkTraderAnswer('2 + 3', 5, 'shares'), 'invalid')
  for (const text of ['', '0x10', '3e1', '30%']) assert.equal(checkTraderAnswer(text, 30), 'invalid')
})
