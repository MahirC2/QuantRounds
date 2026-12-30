import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { LearnHub } from '@/components/learn-hub'
import { getCatalog } from '@/lib/problem-source'
import './path.css'
import './learn.css'

export const metadata = {
  title: 'Learn',
  description: 'Choose a quant developer or quant trader path and practise with guided playlists.',
}

export default async function LearnPage() {
  await connection()
  const problems = await getCatalog()
  return <>
    <Header problems={problems ?? []} learn />
    <main className="wrap learning-path"><LearnHub catalog={problems} /></main>
  </>
}
