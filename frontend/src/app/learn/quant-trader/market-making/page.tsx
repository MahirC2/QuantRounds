import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { MarketMakingSimulator } from '@/components/market-making-simulator'
import { quantTraderHref } from '@/lib/quant-trader'
import { getCatalog } from '@/lib/problem-source'
import '../../path.css'
import '../trader.css'

export const metadata = {
  title: 'Market-Making Simulator',
  description: 'Quote a synthetic order book through changing market conditions and review your exposure and P&L.',
}

export default async function MarketMakingPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path trader-page">
      <Link href={quantTraderHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> Quant Trader Path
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
