import { connection } from 'next/server'
import { Header } from '@/components/catalog'
import { LearnerRoadmap } from '@/components/learner-roadmap'
import { getCatalog } from '@/lib/problem-source'
import './roadmap.css'

export const metadata = {
  title: 'Learning Roadmap',
  description: 'Explore the QuantRounds developer and trader curricula in list and tree views.',
}

export default async function RoadmapPage() {
  await connection()
  const catalog = await getCatalog()
  return <>
    <Header problems={catalog ?? []} roadmap />
    <main className="wrap roadmap"><LearnerRoadmap catalog={catalog} /></main>
  </>
}
