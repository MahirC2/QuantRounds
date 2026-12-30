import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { QuantDeveloperPath } from '@/components/learning-path'
import { pathModules } from '@/lib/learning-path'
import { marketDataDebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { getCatalog } from '@/lib/problem-source'
import './path.css'

export const metadata = {
  title: 'Quant Developer Path',
  description: 'Study C++ performance, market data and networking, and exchange mechanics with short lessons and hands-on C++ challenges.',
}

export default async function LearnPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main>
      {problems ? <QuantDeveloperPath modules={pathModules(problems)}
        capstone={problems.find(problem => problem.slug === marketDataCapstoneSlug)}
        debuggingAvailable={problems.some(problem => problem.slug === marketDataDebuggingSlug)} /> : <BankNotice unavailable />}
    </main>
  </>
}
