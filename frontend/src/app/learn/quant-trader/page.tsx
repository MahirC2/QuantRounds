import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { QuantTraderPath } from '@/components/trader-drills'
import { learnHref } from '@/lib/learning-path'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'
import './trader.css'

export const metadata = {
  title: 'Quant Trader Path',
  description: 'Practice probability, expected value, and inventory risk, then quote a synthetic market.',
}

export default async function QuantTraderPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path trader-page">
      <Link href={learnHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> Learn
      </Link>
      <QuantTraderPath />
    </main>
  </>
}
