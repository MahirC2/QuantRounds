import { notFound } from 'next/navigation'
import { AccountMenu } from '@/components/account-menu'
import { Brand } from '@/components/brand'
import { BankNotice } from '@/components/bank-notice'
import { QuestionPaywall } from '@/components/question-paywall'
import { questionTier } from '@/lib/question-access'
import { proQuestionAccess } from '@/lib/server-question-access'
import { TraderQuestion } from '@/components/trader-question'
import { originalTraderDrills, traderDrills } from '@/lib/quant-trader'
import { traderQuestionContext } from '@/lib/trader-question-navigation'
import generatedSolutions from '../../../../../../content/trading-solutions.json'
import './question.css'

const solutions: Readonly<Record<string, { question: string; hint: string; explanation: string }>> = generatedSolutions

type QuestionPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: QuestionPageProps) {
  const { id } = await params
  const drill = traderDrills.find(drill => drill.id === id)
  return drill ? { title: drill.title, description: drill.summary || undefined } : {}
}

export default async function TraderQuestionPage({ params, searchParams }: QuestionPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const summary = traderDrills.find(drill => drill.id === id)
  const solution = originalTraderDrills.find(drill => drill.id === id) ?? solutions[id]
  if (!summary || !solution) notFound()
  const access = questionTier('trading', id) === 'Free' || await proQuestionAccess()
  const drill = { ...summary, question: solution.question, hint: solution.hint, explanation: solution.explanation }

  return <>
    <header className="trading-question-header">
      <div className="wrap">
        <Brand />
        <AccountMenu compact />
      </div>
    </header>
    {access === null ? <main><BankNotice unavailable /></main>
      : !access ? <main><QuestionPaywall title={summary.title} /></main>
        : <TraderQuestion key={drill.id} drill={drill} context={traderQuestionContext(query, id)} />}
  </>
}
