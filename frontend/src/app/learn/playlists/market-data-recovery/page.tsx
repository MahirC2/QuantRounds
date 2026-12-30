import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { MarketDataRecoveryPlaylist } from '@/components/practice-playlist'
import { marketDataRecoveryPlaylist } from '@/lib/practice-playlists'
import { getCatalog } from '@/lib/problem-source'
import '../../path.css'
import '../../learn.css'

export const metadata = { title: marketDataRecoveryPlaylist.title, description: marketDataRecoveryPlaylist.description }

export default async function MarketDataRecoveryPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path"><MarketDataRecoveryPlaylist catalog={problems} /></main>
  </>
}
