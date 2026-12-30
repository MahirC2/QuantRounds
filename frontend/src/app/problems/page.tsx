import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { ProblemBank } from '@/components/problem-bank'
import { getCatalog } from '@/lib/problem-source'
import './bank.css'

export const metadata = {
  title: 'Question bank',
  description: 'Search QuantRounds C++ challenges and trading drills by topic, difficulty and progress.',
}

export default async function BankPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} bank />
    <main>
      <ProblemBank problems={problems} />
    </main>
  </>
}
