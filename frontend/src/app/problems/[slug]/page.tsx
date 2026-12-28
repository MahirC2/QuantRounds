import { notFound } from 'next/navigation'
import { getCatalog, getProblem } from '@/lib/problem-source'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { Workspace } from '@/components/workspace'
import './workspace.css'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const problem = await getProblem(slug)
  return { title: problem?.title, description: problem?.summary }
}

export default async function ProblemPage({ params }: Props) {
  const { slug } = await params
  const [problems, problem] = await Promise.all([getCatalog(), getProblem(slug)])
  if (problem === undefined) notFound()
  if (!problems || !problem) return <>
    <Header problems={problems ?? []} />
    <main><BankNotice unavailable /></main>
  </>
  if (!problems.some(item => item.slug === slug)) notFound()
  return <Workspace key={slug} problem={problem} problems={problems} />
}
