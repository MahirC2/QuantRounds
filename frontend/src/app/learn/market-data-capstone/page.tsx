import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { MarketDataCapstone } from '@/components/market-data-capstone'
import { marketDataDebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { marketDataRecoveryId } from '@/lib/practice-playlists'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'
import './replay.css'

export const metadata = {
  title: 'Market Data Capstone',
  description: 'Replay a synthetic market-data feed, recover missing sequences, and rebuild the order book in C++.',
}

export default async function MarketDataCapstonePage({ searchParams }: { searchParams: Promise<{ path?: string | string[] }> }) {
  await connection()
  const [problems, params] = await Promise.all([getCatalog(), searchParams])
  if (problems && !problems.some(problem => problem.slug === marketDataCapstoneSlug)) notFound()
  return <>
    <Header problems={problems ?? []} learn />
    <main>{problems ? <MarketDataCapstone debuggingAvailable={problems.some(problem => problem.slug === marketDataDebuggingSlug)}
      recoveryPlaylist={params.path === marketDataRecoveryId} />
      : <BankNotice unavailable />}</main>
  </>
}
