import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { QuantTraderPath } from '@/components/trader-drills'
import { learnHref } from '@/lib/learning-path'
import { traderQuestionContext } from '@/lib/trader-question-navigation'
import '../path.css'
import './trader.css'
import './exchange.css'

export const metadata = {
  title: 'Quant Trader Path',
  description: 'Practice probability and risk, replay orders on Coinbase Exchange rules, and quote a simulated market.',
}

export default async function QuantTraderPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await connection()
  const query = await searchParams
  const context = traderQuestionContext(query)
  const bankHref = context.filters ? context.backHref : undefined
  return <>
    <Header learn />
    <main className="wrap learning-path trader-page">
      <Link href={bankHref ?? learnHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> {bankHref ? 'Question bank' : 'Learn'}
      </Link>
      <QuantTraderPath query={bankHref ? context.query : '?from=path'} />
    </main>
  </>
}
