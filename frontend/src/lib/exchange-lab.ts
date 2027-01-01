import { quantTraderHref } from './quant-trader'

export const exchangeLabId = 'exchange-lab'
export const exchangeLabHref = quantTraderHref + '/' + exchangeLabId
export const exchangeLabTitle = 'Coinbase Exchange Order Book Lab'
export const matchingRulesHref = 'https://docs.cdp.coinbase.com/exchange/concepts/matching-engine'
export const tradingRulesHref = 'https://www.coinbase.com/legal/trading_rules'

export type ExchangeSide = 'buy' | 'sell'
export type RestingOrder = { id: string; side: ExchangeSide; cents: number; lots: number; arrival: number }
type LimitOrder = Pick<RestingOrder, 'side' | 'cents' | 'lots'> & { timeInForce: 'GTC' | 'IOC' }
type Fill = { kind: 'fill'; orderId: string; cents: number; lots: number }
type Event = Fill | { kind: 'rest' | 'cancel'; lots: number; cents: number }

type Frame = {
  book: readonly RestingOrder[]
  executed: number
  weightedCents: number
  event?: Event
}

export function bookSide(book: readonly RestingOrder[], side: ExchangeSide) {
  const priceOrder = side === 'buy' ? -1 : 1
  return book.filter(order => order.side === side)
    .sort((a, b) => priceOrder * (a.cents - b.cents) || a.arrival - b.arrival)
}

// One lot is 0.01 BTC in the exercise. Price and quantity stay integer during matching.
// The replay models public limit-order rules for orders from different participants.
export function replayLimitOrder(book: readonly RestingOrder[], incoming: LimitOrder) {
  const opposite = incoming.side === 'buy' ? 'sell' : 'buy'
  const frames: Frame[] = [{ book, executed: 0, weightedCents: 0 }]
  const fills: Fill[] = []
  let current = book
  let remaining = incoming.lots
  let executed = 0
  let weightedCents = 0

  for (const resting of bookSide(book, opposite)) {
    const crosses = incoming.side === 'buy' ? resting.cents <= incoming.cents : resting.cents >= incoming.cents
    if (!crosses || remaining === 0) break
    const lots = Math.min(resting.lots, remaining)
    const fill: Fill = { kind: 'fill', orderId: resting.id, cents: resting.cents, lots }
    current = current.flatMap(order => order.id !== resting.id ? [order]
      : order.lots === lots ? [] : [{ ...order, lots: order.lots - lots }])
    remaining -= lots
    executed += lots
    weightedCents += lots * resting.cents
    fills.push(fill)
    frames.push({ book: current, executed, weightedCents, event: fill })
  }

  if (remaining > 0) {
    const kind = incoming.timeInForce === 'GTC' ? 'rest' : 'cancel'
    if (kind === 'rest') {
      const arrival = current.reduce((last, order) => Math.max(last, order.arrival), 0) + 1
      current = [...current, { side: incoming.side, cents: incoming.cents, id: 'You', lots: remaining, arrival }]
    }
    frames.push({ book: current, executed, weightedCents, event: { kind, lots: remaining, cents: incoming.cents } })
  }
  return {
    frames, fills, executed,
    averageCents: executed ? weightedCents / executed : null,
    resting: incoming.timeInForce === 'GTC' ? remaining : 0,
    cancelled: incoming.timeInForce === 'IOC' ? remaining : 0,
  }
}

type Scenario = {
  id: string
  title: string
  orders: readonly RestingOrder[]
  incoming: LimitOrder
  question: string
  unit: 'USD' | 'BTC'
  hint: string
  explanation: string
  answer: (replay: ReturnType<typeof replayLimitOrder>) => number
}

function bid(id: string, dollars: number, lots: number, arrival: number): RestingOrder {
  return { id, side: 'buy', cents: dollars * 100, lots, arrival }
}

function ask(id: string, dollars: number, lots: number, arrival: number): RestingOrder {
  return { id, side: 'sell', cents: dollars * 100, lots, arrival }
}

const bids = [bid('D', 67006, 25, 1), bid('E', 67004, 40, 2), bid('F', 67001, 75, 3)]
const asks = [ask('A', 67010, 30, 4), ask('B', 67012, 60, 5), ask('C', 67015, 90, 6)]

export const exchangeScenarios: readonly Scenario[] = [
  {
    id: 'sweep',
    title: 'Walk the ask',
    orders: [...bids, ...asks],
    incoming: { side: 'buy', cents: 6701400, lots: 80, timeInForce: 'IOC' },
    question: 'What is the volume-weighted average fill price in USD per BTC?',
    unit: 'USD',
    hint: 'Buy from the lowest ask first. Weight each resting price by the quantity filled there.',
    explanation: 'The first 0.30 BTC fills at $67,010.00. The next 0.50 BTC fills at $67,012.00. Both trades use the resting prices. Dividing their combined cost by 0.80 BTC gives $67,011.25.',
    answer: replay => (replay.averageCents ?? 0) / 100,
  },
  {
    id: 'queue',
    title: 'Read the queue',
    orders: [...bids, ask('A', 67010, 30, 4), ask('B', 67010, 45, 5), ask('C', 67010, 30, 6), ask('G', 67012, 55, 7)],
    incoming: { side: 'buy', cents: 6701000, lots: 60, timeInForce: 'IOC' },
    question: 'How much of resting order B fills, in BTC?',
    unit: 'BTC',
    hint: 'At the same price, the order that arrived first is matched first. A arrived before B, then C.',
    explanation: 'The buy order first fills all 0.30 BTC of A. The remaining 0.30 BTC goes to B. B keeps 0.15 BTC on the book, and C stays untouched.',
    answer: replay => (replay.fills.find(fill => fill.orderId === 'B')?.lots ?? 0) / 100,
  },
  {
    id: 'remainder',
    title: 'Rest or cancel',
    orders: [...bids, ...asks],
    incoming: { side: 'sell', cents: 6700400, lots: 100, timeInForce: 'GTC' },
    question: 'How much of the sell order remains resting at the limit, in BTC?',
    unit: 'BTC',
    hint: 'The sell order can trade at its limit or higher. A good-til-canceled order leaves its unfilled quantity on the book.',
    explanation: 'The two eligible bids fill 0.65 BTC. The $67,001.00 bid is below the sell limit. The unfilled 0.35 BTC becomes a new ask at $67,004.00. Compare IOC to see the same remainder cancel.',
    answer: replay => replay.resting / 100,
  },
]
