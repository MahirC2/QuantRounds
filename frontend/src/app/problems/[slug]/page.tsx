import { notFound } from 'next/navigation'
import { problems } from '@/lib/problems'
import { Workspace } from '@/components/workspace'
import './workspace.css'

type Props = { params: Promise<{ slug: string }> }

export const dynamicParams = false
export function generateStaticParams() {
  return problems.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const problem = problems.find(item => item.slug === slug)
  return { title: problem?.title, description: problem?.description[0] }
}

export default async function ProblemPage({ params }: Props) {
  const { slug } = await params
  const index = problems.findIndex(item => item.slug === slug)
  if (index === -1) notFound()
  return <Workspace key={slug} index={index} />
}
