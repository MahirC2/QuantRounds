'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, RotateCcw } from 'lucide-react'
import {
  advanceMarket, inventoryLimit, marketPnl, marketRounds, marketView, maxQuoteOffset, maxQuoteSize,
  startMarketSession, type Fill, type MarketSession, type Quote, type Turn,
} from '@/lib/market-making'
import { tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import { useTraderProgress } from '@/lib/trader-progress'
import { Button } from './ui/button'

const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const money = (cents: number) => moneyFormat.format(cents / 100)
const signed = (value: number) => value > 0 ? '+' + value : String(value)
const pnlLabel = (cents: number) => (cents > 0 ? '+' : '') + money(cents)
const fillLabel = (fill: Fill) => `${fill.side === 'Buy' ? 'Bought' : 'Sold'} ${fill.size} @ ${money(fill.price)}`

const starterInputs = { bidOffset: '-2', bidSize: '3', askOffset: '2', askSize: '3' }
const waitQuote: Quote = { bidOffset: 0, bidSize: 0, askOffset: 0, askSize: 0 }

function readNumber(value: string) {
  return value.trim() ? Number(value) : NaN
}

function OrderBook({ bids, asks }: Pick<ReturnType<typeof marketView>, 'bids' | 'asks'>) {
  const maxDepth = Math.max(...[...bids, ...asks].map(level => level.size))
  return <section className="market-card" aria-labelledby="market-book-title">
    <h2 id="market-book-title">Market order book</h2>
    <p>Outside orders at your price have queue priority.</p>
    <div className="market-ladders">
      {[{ side: 'Bids', levels: bids }, { side: 'Asks', levels: asks }].map(({ side, levels }) =>
        <table key={side} className="market-ladder" data-side={side}>
          <caption>{side}</caption>
          <thead><tr><th scope="col">Price</th><th scope="col">Size</th></tr></thead>
          <tbody>{levels.map(({ price, size }) => <tr key={price}>
            <th scope="row">{money(price)}</th>
            <td><span className="market-depth" aria-hidden="true" style={{ width: (size / maxDepth) * 100 + '%' }} />
              <span className="market-depth-value">{size}</span></td>
          </tr>)}</tbody>
        </table>)}
    </div>
  </section>
}

function TradeHistory({ turns }: { turns: readonly Turn[] }) {
  const scale = Math.max(1, ...turns.map(turn => Math.abs(turn.pnl)))
  return <section className="market-card market-history" aria-labelledby="market-history-title">
    <h2 id="market-history-title">Session history</h2>
    {turns.length === 0 ? <p>Advance one round to see how the flow affected your book.</p> : <>
      <figure className="market-pnl-chart">
        <figcaption>Mark-to-market P&L by round</figcaption>
        <div className="market-pnl-plot" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${marketRounds}, minmax(0, 1fr))` }}>
          {turns.map(({ pnl }, index) => <div key={index} className="market-pnl-column" title={`Round ${index + 1} ${pnlLabel(pnl)}`}>
            <span data-negative={pnl < 0 || undefined} data-zero={pnl === 0 || undefined}
              style={{ height: Math.max(2, Math.abs(pnl) / scale * 47) + '%' }} />
          </div>)}
        </div>
        <p>Above the center line is profit and below it is loss. Values appear in the log.</p>
      </figure>
      <div className="market-log" tabIndex={0} role="region" aria-label="Session log">
        <table>
          <thead><tr><th scope="col">Round</th><th scope="col">Market flow</th><th scope="col">Your fill</th>
            <th scope="col">Inventory</th><th scope="col">P&amp;L</th></tr></thead>
          <tbody>{turns.map((turn, index) => <tr key={index}>
            <th scope="row">{index + 1}<small>{turn.regime}</small></th>
            <td>{turn.flow} {turn.flowSize}<small>Mid {signed(turn.midMove)}¢</small></td>
            <td>{turn.fill ? fillLabel(turn.fill) : 'No fill'}</td>
            <td>{signed(turn.inventory)}</td><td data-negative={turn.pnl < 0 || undefined}>{pnlLabel(turn.pnl)}</td>
          </tr>).reverse()}</tbody>
        </table>
      </div>
    </>}
  </section>
}

export function MarketMakingSimulator() {
  const { markMarketMakingComplete } = useTraderProgress()
  const [session, setSession] = useState(startMarketSession)
  const [previous, setPrevious] = useState<Pick<MarketSession, 'cash' | 'peakInventory' | 'drawdown'>>()
  const [inputs, setInputs] = useState(starterInputs)
  const [error, setError] = useState('')
  const view = marketView(session)
  const last = session.turns.at(-1)
  const round = Math.min(session.turns.length + 1, marketRounds)
  const pnl = marketPnl(session)
  const filled = session.turns.reduce((sum, turn) => sum + (turn.fill?.size ?? 0), 0)

  function advance(quote: Quote) {
    const next = advanceMarket(session, quote)
    if ('error' in next) {
      setError(next.error)
      return
    }
    setSession(next.session)
    setError('')
    if (next.session.settlement) markMarketMakingComplete()
  }

  function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    advance({ bidOffset: readNumber(inputs.bidOffset), bidSize: readNumber(inputs.bidSize),
      askOffset: readNumber(inputs.askOffset), askSize: readNumber(inputs.askSize) })
  }

  function reset() {
    if (session.settlement) setPrevious({ cash: session.cash, peakInventory: session.peakInventory, drawdown: session.drawdown })
    setSession(startMarketSession())
    setInputs(starterInputs)
    setError('')
  }

  return <>
    <section className="market-stats" aria-label="Trading results">
      <div><span>{session.settlement ? 'Net P&L' : 'Mark-to-market P&L'}</span><strong className="market-pnl" data-negative={pnl < 0 || undefined}>{pnlLabel(pnl)}</strong></div>
      <div><span>Inventory</span><strong>{signed(session.inventory)} <small>shares</small></strong></div>
      <div><span>Filled shares</span><strong>{filled}</strong></div>
      <div><span>Max drawdown</span><strong>{money(session.drawdown)}</strong></div>
    </section>

    <section className="market-desk" aria-label="Current market">
      <div><span>{session.settlement ? 'Session complete' : `Round ${round} / ${marketRounds}`}</span>
        <strong data-regime={view.regime}>{view.regime}</strong> <span>Mid {money(session.mid)}</span></div>
      <Button variant="outline" size="sm" disabled={session.turns.length === 0} onClick={reset}>
        <RotateCcw size={14} aria-hidden="true" /> Reset session
      </Button>
    </section>

    <div className="market-grid">
      <OrderBook bids={view.bids} asks={view.asks} />
      {session.settlement ? <section className="market-card market-review" aria-labelledby="market-review-title">
        <h2 id="market-review-title">Session review</h2>
        <p>Peak exposure was {session.peakInventory} shares against a {inventoryLimit}-share limit. The session ended with
          {' '}{signed(session.settlement.inventory)} shares, and closing that inventory cost {money(session.settlement.cost)} versus the final mid.</p>
        {previous && <p>Previous run had {pnlLabel(previous.cash)} net P&amp;L, {previous.peakInventory} shares of peak exposure,
          and {money(previous.drawdown)} max drawdown.</p>}
        <p>Which fills happened before the mid moved against you? Replay the same market with different quote sizes or offsets
          and compare your net P&amp;L, peak inventory, and drawdown.</p>
        <div className="market-actions">
          <Button onClick={reset}><RotateCcw size={15} aria-hidden="true" /> Replay market</Button>
          <Button asChild variant="outline"><Link href={tradingFundamentalsPlaylist.href}>Back to Trading Fundamentals</Link></Button>
        </div>
      </section> : <section className="market-card" aria-labelledby="your-quotes-title">
        <h2 id="your-quotes-title">Your quotes</h2>
        <p>Offsets are relative to the current mid, with one tick equal to 1¢. Set a size to zero to leave that side off.
          Quotes last one round and inventory is capped at ±{inventoryLimit} shares.</p>
        <form onSubmit={post} noValidate>
          <div className="market-quote-sides">
            {(['bid', 'ask'] as const).map(side => {
              const offsetKey = `${side}Offset` as const
              const sizeKey = `${side}Size` as const
              const offset = readNumber(inputs[offsetKey])
              const size = readNumber(inputs[sizeKey])
              const quoted = size > 0 && Number.isInteger(offset) && Math.abs(offset) <= maxQuoteOffset
              return <fieldset key={side} data-side={side}>
                <legend>{side === 'bid' ? 'Bid' : 'Ask'}</legend>
                <div className="market-quote-fields">
                  <div><label htmlFor={offsetKey}>Offset (ticks)</label>
                    <input id={offsetKey} type="number" inputMode="text" min={-maxQuoteOffset} max={maxQuoteOffset} step="1" value={inputs[offsetKey]}
                      onChange={event => { setInputs({ ...inputs, [offsetKey]: event.target.value }); setError('') }} /></div>
                  <div><label htmlFor={sizeKey}>Size (shares)</label>
                    <input id={sizeKey} type="number" min="0" max={maxQuoteSize} step="1" value={inputs[sizeKey]}
                      onChange={event => { setInputs({ ...inputs, [sizeKey]: event.target.value }); setError('') }} /></div>
                </div>
                <div className="market-quote-price"><span>Quote price</span><strong>{quoted ? money(session.mid + offset) : '—'}</strong></div>
              </fieldset>
            })}
          </div>
          <p>Room to buy {Math.min(maxQuoteSize, inventoryLimit - session.inventory)} · Room to sell {Math.min(maxQuoteSize, inventoryLimit + session.inventory)} shares</p>
          {error && <p className="market-error" role="alert">{error}</p>}
          <div className="market-actions">
            <Button type="submit">Post quotes <ArrowRight size={15} aria-hidden="true" /></Button>
            <Button type="button" variant="outline" onClick={() => advance(waitQuote)}>Sit out</Button>
            <Button type="button" variant="ghost" onClick={() => {
              setInputs({ ...inputs, bidOffset: String(view.bids[0].price - session.mid), askOffset: String(view.asks[0].price - session.mid) })
              setError('')
            }}>Match market prices</Button>
          </div>
        </form>
      </section>}
    </div>

    <p className="market-update" role="status" aria-atomic="true">
      {last ? <>Round {session.turns.length} · Market {last.flow === 'Buy' ? 'bought' : 'sold'} {last.flowSize} shares.
        {' '}{last.fill ? fillLabel(last.fill) + '.' : last.depthAhead === null ? `You had no ${last.flow === 'Buy' ? 'ask' : 'bid'}.`
          : `No fill. ${last.depthAhead} shares were ahead of your quote.`} Mid moved {signed(last.midMove)}¢.</>
        : 'Post quotes or sit out to reveal the first market order.'}
    </p>
    <TradeHistory turns={session.turns} />
  </>
}
