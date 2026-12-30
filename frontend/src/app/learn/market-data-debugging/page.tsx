import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { MarketDataDebugging } from '@/components/market-data-debugging'
import { marketDataDebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { getCatalog, getProblem } from '@/lib/problem-source'
import '../path.css'
import './debugging.css'

export const metadata = {
  title: 'The Bid That Came Back',
  description: 'Investigate a market-data incident, check a regression case, and patch the C++ feed handler.',
}

export default async function MarketDataDebuggingPage() {
  await connection()
  const [problems, problem] = await Promise.all([getCatalog(), getProblem(marketDataDebuggingSlug)])
  if (problem === undefined || (problems && !problems.some(item => item.slug === marketDataDebuggingSlug))) notFound()
  return <>
    <Header problems={problems ?? []} learn />
    <main>{problems && problem
      ? <MarketDataDebugging starter={problem.starter} reference={problem.reference}
        capstoneAvailable={problems.some(item => item.slug === marketDataCapstoneSlug)} />
      : <BankNotice unavailable />}</main>
  </>
}
