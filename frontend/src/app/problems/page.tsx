import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { ProblemBank } from '@/components/problem-bank'
import { getCatalog } from '@/lib/problem-source'
import './bank.css'

export const metadata = {
  title: 'Problem bank',
  description: 'Search C++ practice problems for market data, order books, networking and low-latency systems.',
}

export default async function BankPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} bank />
    <main>
      {problems?.length ? <ProblemBank problems={problems} /> : <BankNotice unavailable={problems === null} />}
    </main>
  </>
}
