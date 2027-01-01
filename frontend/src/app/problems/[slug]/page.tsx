import { notFound } from 'next/navigation'
import { getCatalog, lockedProblem } from '@/lib/problem-source'
import { getRequestProblem } from '@/lib/server-question-access'
import { QuestionPaywall } from '@/components/question-paywall'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { Workspace } from '@/components/workspace'
import './workspace.css'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const problem = (await getCatalog())?.find(item => item.slug === slug)
  return { title: problem?.title, description: problem?.summary }
}

export default async function ProblemPage({ params }: Props) {
  const { slug } = await params
  const [problems, problem] = await Promise.all([getCatalog(), getRequestProblem(slug)])
  if (problem === undefined) notFound()
  if (!problems || !problem) return <>
    <Header />
    <main><BankNotice unavailable /></main>
  </>
  const summary = problems.find(item => item.slug === slug)
  if (!summary) notFound()
  if (problem === lockedProblem) return <>
    <Header />
    <main><QuestionPaywall title={summary.title} /></main>
  </>
  return <Workspace key={slug} problem={problem} problems={problems} />
}
