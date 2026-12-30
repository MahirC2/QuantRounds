import { marketDataDebuggingSlug } from '@/lib/market-data-debugging'
import { DebuggingIncidentPage } from './incident-page'

export const metadata = {
  title: 'The Bid That Came Back',
  description: 'Investigate a market-data incident, check a regression case, and patch the C++ feed handler.',
}

export default function MarketDataDebuggingPage() {
  return <DebuggingIncidentPage slug={marketDataDebuggingSlug} />
}
