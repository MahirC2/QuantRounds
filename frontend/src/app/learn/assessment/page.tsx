import { connection } from 'next/server'
import { CodingAssessment } from '@/components/assessment'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { assessmentProblem, assessmentSlugs } from '@/lib/assessment'
import { getCatalog, getProblem } from '@/lib/problem-source'
import '../path.css'
import '../../problems/[slug]/workspace.css'
import './assessment.css'

export const metadata = {
  title: 'Quant Developer Coding Assessment',
  description: 'Practice a 45-minute C++ coding round with two trading systems problems, public tests, and a graded review.',
}

export default async function AssessmentPage() {
  await connection()
  const [catalog, details] = await Promise.all([
    getCatalog(),
    Promise.all(assessmentSlugs.map(async slug => {
      const problem = await getProblem(slug)
      return problem ? assessmentProblem(problem, slug) : undefined
    })),
  ])
  const problems = details.filter(problem => problem && catalog?.some(item => item.slug === problem.slug))
    .filter(problem => problem !== undefined)

  return <>
    <Header problems={catalog ?? []} learn />
    <main>
      {problems.length === assessmentSlugs.length ? <CodingAssessment problems={problems} /> : <BankNotice unavailable />}
    </main>
  </>
}
