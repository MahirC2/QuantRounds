import { connection } from 'next/server'
import { CodingAssessment } from '@/components/assessment'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { assessmentProblem, assessmentSlugs } from '@/lib/assessment'
import { getCatalog, lockedProblem } from '@/lib/problem-source'
import { getRequestProblem } from '@/lib/server-question-access'
import { QuestionPaywall } from '@/components/question-paywall'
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
      const problem = await getRequestProblem(slug)
      return problem && problem !== lockedProblem ? assessmentProblem(problem, slug) : problem
    })),
  ])
  const locked = details.includes(lockedProblem)
  const problems = details.flatMap(problem => problem && problem !== lockedProblem &&
    catalog?.some(item => item.slug === problem.slug) ? [problem] : [])

  return <>
    <Header learn />
    <main>
      {locked ? <QuestionPaywall title={metadata.title} />
        : problems.length === assessmentSlugs.length ? <CodingAssessment problems={problems} /> : <BankNotice unavailable />}
    </main>
  </>
}
