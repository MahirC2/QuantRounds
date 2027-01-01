import { Header } from '@/components/catalog'
import { PricingPlans } from '@/components/pricing-plans'
import './pricing.css'

export const metadata = {
  title: 'Pricing',
  description: 'Compare QuantRounds Free and Pro, and manage your subscription through Stripe.',
}

export default async function PricingPage({ searchParams }: {
  searchParams: Promise<{ checkout?: string | string[] }>
}) {
  const { checkout } = await searchParams
  return <>
    <Header pricing />
    <main className="wrap pricing-page">
      <h1>Plans and pricing</h1>
      <p>Start with free Trading and C++ questions. Pro opens the full question bank and adds native benchmarks.</p>
      <PricingPlans returned={checkout === 'returned'} cancelled={checkout === 'cancelled'} />
    </main>
  </>
}
