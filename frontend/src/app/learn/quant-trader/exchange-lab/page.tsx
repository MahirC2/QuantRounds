import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { Header } from '@/components/catalog'
import { ExchangeLab } from '@/components/exchange-lab'
import { exchangeLabId, exchangeLabTitle, matchingRulesHref, tradingRulesHref } from '@/lib/exchange-lab'
import { quantTraderHref } from '@/lib/quant-trader'
import { roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import '../../path.css'
import '../exchange.css'

export const metadata = {
  title: exchangeLabTitle,
  description: 'Predict how limit orders fill under Coinbase Exchange rules and replay changes in the BTC-USD order book.',
}

export default async function ExchangeLabPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await connection()
  const query = await searchParams
  const fromRoadmap = query.from === 'roadmap'
  const back = fromRoadmap ? roadmapViewHref(roadmapView(query.view), 'trading', exchangeLabId) : quantTraderHref
  return <>
    <Header learn />
    <main className="wrap learning-path exchange-page">
      <Link className="path-related path-back" href={back}>
        <ArrowLeft size={15} aria-hidden="true" /> {fromRoadmap ? 'Roadmap' : 'Quant Trader Path'}
      </Link>
      <header className="exchange-hero">
        <h1>Coinbase Exchange order book</h1>
        <p>Predict what happens to a BTC-USD limit order, then replay each fill and see how the book changes.</p>
        <p className="exchange-scope">The prices and orders are synthetic. The lab uses Coinbase Exchange’s price-time and order-duration rules, with fees and self-trade prevention outside the exercise.</p>
        <div className="exchange-sources">
          <a className="path-related" href={matchingRulesHref}>Matching engine rules <ArrowUpRight size={15} aria-hidden="true" /></a>
          <a className="path-related" href={tradingRulesHref}>Trading rules <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </header>
      <ExchangeLab />
    </main>
  </>
}
