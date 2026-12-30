import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { MarketDataDebugging } from '@/components/market-data-debugging'
import { pathHref } from '@/lib/learning-path'
import { debuggingIncidents, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug, type DebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneHref, marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { getCatalog, getProblem } from '@/lib/problem-source'
import '../path.css'
import './debugging.css'

export async function DebuggingIncidentPage({ slug }: { slug: DebuggingSlug }) {
  await connection()
  const [problems, problem] = await Promise.all([getCatalog(), getProblem(slug)])
  if (problem === undefined || (problems && !problems.some(item => item.slug === slug))) notFound()

  const first = problems?.find(item => item.slug === marketDataDebuggingSlug)
  const recovery = problems?.find(item => item.slug === marketDataRecoveryDebuggingSlug)
  const capstone = problems?.find(item => item.slug === marketDataCapstoneSlug)
  const previous = slug === marketDataRecoveryDebuggingSlug && first
    ? { href: debuggingIncidents[marketDataDebuggingSlug].href, title: first.title }
    : capstone ? { href: marketDataCapstoneHref, title: capstone.title } : { href: pathHref, title: 'Quant Developer Path' }
  const next = slug === marketDataDebuggingSlug && recovery
    ? { href: debuggingIncidents[marketDataRecoveryDebuggingSlug].href, title: recovery.title }
    : undefined

  return <>
    <Header problems={problems ?? []} learn />
    <main>{problems && problem
      ? <MarketDataDebugging key={slug} slug={slug} title={problem.title} starter={problem.starter}
        reference={problem.reference} previous={previous} next={next} />
      : <BankNotice unavailable />}</main>
  </>
}
