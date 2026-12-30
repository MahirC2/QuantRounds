export const inventoryLimit = 12
export const maxQuoteSize = 8
export const maxQuoteOffset = 20

type Flow = 'Buy' | 'Sell'
type Regime = 'Balanced' | 'Sell pressure' | 'Rebound'
type Level = { price: number; size: number }
type Book = { bids: Level[]; asks: Level[] }
export type Quote = { bidOffset: number; bidSize: number; askOffset: number; askSize: number }

// Prices are integer cents. This synthetic tape lets learners compare two quoting policies.
const tape = [
  ['Balanced', 'Buy', 7, 1], ['Balanced', 'Sell', 8, -1], ['Balanced', 'Buy', 11, 1],
  ['Balanced', 'Sell', 10, -1], ['Balanced', 'Sell', 8, 0],
  ['Sell pressure', 'Sell', 12, -4], ['Sell pressure', 'Sell', 16, -5], ['Sell pressure', 'Sell', 13, -6],
  ['Sell pressure', 'Buy', 8, 1], ['Sell pressure', 'Sell', 14, -5],
  ['Rebound', 'Buy', 15, 5], ['Rebound', 'Buy', 12, 4], ['Rebound', 'Sell', 8, -1],
  ['Rebound', 'Buy', 14, 4], ['Rebound', 'Buy', 12, 3],
] as const satisfies readonly (readonly [Regime, Flow, number, number])[]

export const marketRounds = tape.length

const markets = {
  Balanced: { halfSpread: 2, bids: [6, 9, 14], asks: [6, 9, 14] },
  'Sell pressure': { halfSpread: 4, bids: [4, 7, 13], asks: [8, 11, 15] },
  Rebound: { halfSpread: 3, bids: [8, 11, 15], asks: [4, 7, 13] },
} satisfies Record<Regime, { halfSpread: number; bids: number[]; asks: number[] }>

export type Fill = { side: Flow; price: number; size: number }
export type Turn = {
  regime: Regime
  flow: Flow
  flowSize: number
  midMove: number
  depthAhead: number | null
  fill: Fill | null
  inventory: number
  pnl: number
}

type Settlement = { inventory: number; cost: number }
export type MarketSession = {
  mid: number
  inventory: number
  cash: number
  peakInventory: number
  highWater: number
  drawdown: number
  turns: readonly Turn[]
  settlement?: Settlement
}

export function startMarketSession(): MarketSession {
  return { mid: 10_000, inventory: 0, cash: 0, peakInventory: 0, highWater: 0, drawdown: 0, turns: [] }
}

function bookAt(mid: number, regime: Regime): Book {
  const { halfSpread, bids, asks } = markets[regime]
  return {
    bids: bids.map((size, distance) => ({ price: mid - halfSpread - distance, size })),
    asks: asks.map((size, distance) => ({ price: mid + halfSpread + distance, size })),
  }
}

export function marketView(session: MarketSession) {
  const regime = tape[Math.min(session.turns.length, marketRounds - 1)][0]
  return { regime, ...bookAt(session.mid, regime) }
}

export function marketPnl({ cash, inventory, mid }: MarketSession) {
  return cash + inventory * mid
}

function quoteError(session: MarketSession, quote: Quote, book: Book) {
  const { bidSize, askSize, bidOffset, askOffset } = quote
  if ([bidSize, askSize].some(size => !Number.isInteger(size) || size < 0 || size > maxQuoteSize)) {
    return `Enter a whole number from 0 to ${maxQuoteSize} for each size.`
  }
  if ((bidSize > 0 && (!Number.isInteger(bidOffset) || Math.abs(bidOffset) > maxQuoteOffset)) ||
    (askSize > 0 && (!Number.isInteger(askOffset) || Math.abs(askOffset) > maxQuoteOffset))) {
    return `Enter a whole number of ticks from −${maxQuoteOffset} to +${maxQuoteOffset} for each active quote.`
  }
  const bid = session.mid + bidOffset
  const ask = session.mid + askOffset
  if ((bidSize > 0 && bid >= book.asks[0].price) || (askSize > 0 && ask <= book.bids[0].price)) {
    return 'Keep each quote passive. The bid must be below the best market ask and the ask above the best market bid.'
  }
  if (bidSize > 0 && askSize > 0 && bid >= ask) return 'Set your bid below your ask.'
  if (session.inventory + bidSize > inventoryLimit) {
    return `Your bid could exceed the inventory limit. Maximum bid size for this round is ${inventoryLimit - session.inventory}.`
  }
  if (session.inventory - askSize < -inventoryLimit) {
    return `Your ask could exceed the inventory limit. Maximum ask size for this round is ${inventoryLimit + session.inventory}.`
  }
}

function closeInventory(inventory: number, book: Book) {
  const levels = inventory > 0 ? book.bids : book.asks
  let remainder = Math.abs(inventory)
  let value = 0
  for (const { price, size } of levels) {
    const shares = Math.min(remainder, size)
    value += price * shares
    remainder -= shares
  }
  return Math.sign(inventory) * value
}

export function advanceMarket(session: MarketSession, quote: Quote): { session: MarketSession } | { error: string } {
  const event = tape[session.turns.length]
  if (!event) return { error: 'This session is complete.' }
  const [regime, flow, flowSize, midMove] = event
  const book = bookAt(session.mid, regime)
  const error = quoteError(session, quote, book)
  if (error) return { error }

  const buyFlow = flow === 'Buy'
  const quotedSize = buyFlow ? quote.askSize : quote.bidSize
  const price = session.mid + (buyFlow ? quote.askOffset : quote.bidOffset)
  const levels = buyFlow ? book.asks : book.bids
  // Outside liquidity on better prices and at the same price trades ahead of the learner.
  const depthAhead = quotedSize ? levels.filter(level => buyFlow ? level.price <= price : level.price >= price)
    .reduce((total, level) => total + level.size, 0) : null
  const fillSize = depthAhead === null ? 0 : Math.max(0, Math.min(quotedSize, flowSize - depthAhead))
  const fill: Fill | null = fillSize ? { side: buyFlow ? 'Sell' : 'Buy', price, size: fillSize } : null
  const shares = buyFlow ? -fillSize : fillSize
  const mid = session.mid + midMove
  const inventory = session.inventory + shares
  const cash = session.cash - (fill ? shares * price : 0)
  const pnl = cash + inventory * mid
  const highWater = Math.max(session.highWater, pnl)
  const turns = [...session.turns, { regime, flow, flowSize, midMove, depthAhead, fill, inventory, pnl }]
  const finished = turns.length === marketRounds
  const finalCash = finished ? cash + closeInventory(inventory, bookAt(mid, regime)) : cash
  return { session: {
    mid, inventory: finished ? 0 : inventory, cash: finalCash,
    peakInventory: Math.max(session.peakInventory, Math.abs(inventory)), highWater,
    drawdown: Math.max(session.drawdown, highWater - (finished ? finalCash : pnl)), turns,
    settlement: finished ? { inventory, cost: pnl - finalCash } : undefined,
  } }
}
