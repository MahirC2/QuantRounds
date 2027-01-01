'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { exchangeLabHref, exchangeLabId, exchangeScenarios } from '@/lib/exchange-lab'
import { marketRounds } from '@/lib/market-making'
import { tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import { marketMakingHref, traderFundamentals, traderModules, traderQuestionHref } from '@/lib/quant-trader'
import { roadmapViewHref } from '@/lib/roadmap-navigation'
import { useTraderProgress } from '@/lib/trader-progress'
import { Difficulty, QuestionNumber } from './problem-meta'
import { Button } from './ui/button'
import { ExchangeBook } from './exchange-book'

export function QuantTraderPath({ query }: { query: string }) {
  const router = useRouter()
  const { solved } = useTraderProgress()
  const count = traderFundamentals.filter(drill => solved.has(drill.id)).length

  // Older bank and playlist links used the drill heading's fragment.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (traderFundamentals.some(drill => drill.id === id)) router.replace(traderQuestionHref(id, query))
  }, [router, query])

  return <>
    <section className="path-hero" aria-labelledby="quant-trader-title">
      <div>
        <h1 id="quant-trader-title">Quant Trader Path</h1>
        <p>Practice calculating odds, valuing a fill, and sizing a trade. Then quote a two-sided market through a sell-off and a rebound.</p>
        <div className="flex flex-wrap gap-x-5">
          <Link href={roadmapViewHref('tree', 'trading')} className="path-related">
            Full Trading roadmap <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link href={tradingFundamentalsPlaylist.href} className="path-related">
            Trading Fundamentals playlist <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link href="/problems?track=trading" className="path-related">
            Browse all Trading questions <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="path-progress">
        <div className="path-progress-heading">
          <h2>Fundamentals progress</h2><span>{count} / {traderFundamentals.length} correct</span>
        </div>
        <progress value={count} max={traderFundamentals.length} aria-label="Trader drills answered correctly" />
        <p>Set your prices and sizes in a {marketRounds}-round synthetic market. Review the fills and exposure each choice creates.</p>
        <Button asChild className="justify-self-start"><Link href={marketMakingHref}>
          Open market-making simulator <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
    </section>
    <section className="exchange-feature" aria-labelledby="trader-exchange-title">
      <div>
        <h2 id="trader-exchange-title">Coinbase Exchange order book lab</h2>
        <p>Read the BTC-USD order book, predict your fills, and replay how each trade changes the queue.</p>
        <Button asChild variant="outline"><Link href={exchangeLabHref}>
          {solved.has(exchangeLabId) ? 'Revisit the exchange lab' : 'Open the exchange lab'} <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
      <figure className="exchange-feature-preview">
        <figcaption>BTC-USD · Practice order book</figcaption>
        <ExchangeBook book={exchangeScenarios[0].orders} peak={90} />
      </figure>
    </section>
    {traderModules.map(({ title, lesson, drills }) => <section key={title} className="path-module trader-module">
      <h2>{title}</h2>
      <p>{lesson}</p>
      <ul className="trader-drills">
        {drills.map(drill => <li key={drill.id} id={drill.id} className="trader-drill">
          <Link href={traderQuestionHref(drill.id, query)}>
            <div className="trader-title-row">
              <QuestionNumber track="trading" position={drill.position} />
              <h3>{drill.title}</h3>
              <Difficulty level={drill.difficulty} />
              {solved.has(drill.id) && <span className="trader-solved"><CheckCircle2 size={15} aria-hidden="true" /> Correct</span>}
            </div>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
    </section>)}
  </>
}
