import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { Dashboard } from '@/components/dashboard'
import { getCatalog } from '@/lib/problem-source'
import './dashboard.css'

export const metadata = { title: 'Dashboard', robots: { index: false } }

export default async function DashboardPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} dashboard />
    <main>
      {problems?.length ? <Dashboard problems={problems} /> : <BankNotice unavailable={problems === null} />}
    </main>
  </>
}
