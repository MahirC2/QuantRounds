import { Header } from '@/components/catalog'
import { TradingFundamentalsPlaylist } from '@/components/practice-playlist'
import { tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import '../../path.css'
import '../../learn.css'

export const metadata = { title: tradingFundamentalsPlaylist.title, description: tradingFundamentalsPlaylist.description }

export default function TradingFundamentalsPage() {
  return <>
    <Header learn />
    <main className="wrap learning-path"><TradingFundamentalsPlaylist /></main>
  </>
}
