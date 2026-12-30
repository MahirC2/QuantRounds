import Link from 'next/link'
import { connection } from 'next/server'
import { ArrowLeft } from 'lucide-react'
import { Header } from '@/components/catalog'
import { QuantTraderPath } from '@/components/trader-drills'
import { learnHref } from '@/lib/learning-path'
import { filterQuery, readFilters, topicsOf } from '@/lib/problem-filter'
import { traderQuestions } from '@/lib/question-bank'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'
import './trader.css'

export const metadata = {
  title: 'Quant Trader Path',
  description: 'Practice probability, expected value, and inventory risk, then quote a synthetic market.',
}

export default async function QuantTraderPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await connection()
  const [problems, query] = await Promise.all([getCatalog(), searchParams])
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  const bankHref = params.get('from') === 'bank'
    ? '/problems' + filterQuery(readFilters(params, topicsOf([...(problems ?? []), ...traderQuestions])))
    : undefined
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path trader-page">
      <Link href={bankHref ?? learnHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> {bankHref ? 'Question bank' : 'Learn'}
      </Link>
      <QuantTraderPath bankHref={bankHref} />
    </main>
  </>
}
