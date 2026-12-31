import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { MarketMakingSimulator } from '@/components/market-making-simulator'
import { roadmapStage, roadmapTrack, roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import { quantTraderHref } from '@/lib/quant-trader'
import { getCatalog } from '@/lib/problem-source'
import '../../path.css'
import '../trader.css'

export const metadata = {
  title: 'Market-Making Simulator',
  description: 'Quote a synthetic order book through changing market conditions and review your exposure and P&L.',
}

export default async function MarketMakingPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await connection()
  const [problems, query] = await Promise.all([getCatalog(), searchParams])
  const fromRoadmap = query.from === 'roadmap'
  const track = query.track ? roadmapTrack(query.track) : undefined
  const backHref = fromRoadmap ? roadmapViewHref(roadmapView(query.view ?? 'list'), track, roadmapStage(query.stage)) : quantTraderHref
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path trader-page">
      <Link href={backHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> {fromRoadmap ? 'Roadmap' : 'Quant Trader Path'}
      </Link>
      <header className="market-hero">
        <h1>Market-Making Simulator</h1>
        <p>Quote one synthetic instrument through balanced flow, a sell-off, and a rebound. Control your inventory while
          the mid moves. Any position left at the end is closed against the market book.</p>
      </header>
      <MarketMakingSimulator />
    </main>
  </>
}
