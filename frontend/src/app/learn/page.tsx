import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { QuantDeveloperPath } from '@/components/learning-path'
import { pathModules } from '@/lib/learning-path'
import { debuggingIncidents, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { orderBookPerformanceSlug } from '@/lib/performance-lab'
import { getCatalog } from '@/lib/problem-source'
import './path.css'

export const metadata = {
  title: 'Quant Developer Path',
  description: 'Study C++ performance, market data and networking, and exchange mechanics with short lessons and hands-on C++ challenges.',
}

export default async function LearnPage() {
  await connection()
  const problems = await getCatalog()
  const debugging = ([marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug] as const).flatMap(slug => {
    const problem = problems?.find(item => item.slug === slug)
    return problem ? [{ ...problem, href: debuggingIncidents[slug].href }] : []
  })
  return <>
    <Header problems={problems ?? []} learn />
    <main>
      {problems ? <QuantDeveloperPath modules={pathModules(problems)}
        capstone={problems.find(problem => problem.slug === marketDataCapstoneSlug)}
        debugging={debugging} performanceAvailable={problems.some(problem => problem.slug === orderBookPerformanceSlug)} />
        : <BankNotice unavailable />}
    </main>
  </>
}
