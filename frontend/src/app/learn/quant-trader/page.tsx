import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { QuantTraderPath } from '@/components/trader-drills'
import { pathHref } from '@/lib/learning-path'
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
      <Link href={pathHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> Quant Developer Path
      </Link>
      <QuantTraderPath />
    </main>
  </>
}
