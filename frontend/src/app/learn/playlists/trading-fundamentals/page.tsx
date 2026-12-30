import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { TradingFundamentalsPlaylist } from '@/components/practice-playlist'
import { tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import { getCatalog } from '@/lib/problem-source'
import '../../path.css'
import '../../learn.css'

export const metadata = { title: tradingFundamentalsPlaylist.title, description: tradingFundamentalsPlaylist.description }

export default async function TradingFundamentalsPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path"><TradingFundamentalsPlaylist /></main>
  </>
}
