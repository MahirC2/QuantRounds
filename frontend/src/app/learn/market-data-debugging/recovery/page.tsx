import { marketDataRecoveryDebuggingSlug } from '@/lib/market-data-debugging'
import { DebuggingIncidentPage } from '../incident-page'

export const metadata = {
  title: 'The Book That Never Caught Up',
  description: 'Investigate a stalled order book, reproduce the failure across two gaps, and patch the C++ recovery handler.',
}

export default function MarketDataRecoveryDebuggingPage({ searchParams }: { searchParams: Promise<{ path?: string | string[] }> }) {
  return <DebuggingIncidentPage slug={marketDataRecoveryDebuggingSlug} searchParams={searchParams} />
}
