import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { Dashboard } from '@/components/dashboard'
import { getCatalog } from '@/lib/problem-source'
import './dashboard.css'

export const metadata = { title: 'Dashboard', robots: { index: false } }

export default async function DashboardPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header dashboard />
    <main>
      <Dashboard problems={problems} />
    </main>
  </>
}
