import { notFound } from 'next/navigation'
import { AccountMenu } from '@/components/account-menu'
import { Brand } from '@/components/brand'
import { TraderQuestion } from '@/components/trader-question'
import { originalTraderDrills, traderDrills } from '@/lib/quant-trader'
import { traderQuestionContext } from '@/lib/trader-question-navigation'
import generatedSolutions from '../../../../../../content/trading-solutions.json'
import './question.css'

const solutions: Readonly<Record<string, { hint: string; explanation: string }>> = generatedSolutions

type QuestionPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: QuestionPageProps) {
  const { id } = await params
  const drill = traderDrills.find(drill => drill.id === id)
  return drill ? { title: drill.title, description: drill.question } : {}
}

export default async function TraderQuestionPage({ params, searchParams }: QuestionPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const summary = traderDrills.find(drill => drill.id === id)
  const solution = originalTraderDrills.find(drill => drill.id === id) ?? solutions[id]
  if (!summary || !solution) notFound()
  const drill = { ...summary, hint: solution.hint, explanation: solution.explanation }

  return <>
    <header className="trading-question-header">
      <div className="wrap">
        <Brand />
        <AccountMenu compact />
      </div>
    </header>
    <TraderQuestion key={drill.id} drill={drill} context={traderQuestionContext(query, id)} />
  </>
}
