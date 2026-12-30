import { notFound } from 'next/navigation'
import { AccountMenu } from '@/components/account-menu'
import { Brand } from '@/components/brand'
import { TraderQuestion } from '@/components/trader-question'
import { traderDrills } from '@/lib/quant-trader'
import { traderQuestionContext } from '@/lib/trader-question-navigation'
import './question.css'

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
  const drill = traderDrills.find(drill => drill.id === id)
  if (!drill) notFound()

  return <>
    <header className="trading-question-header">
      <div className="wrap">
        <Brand />
        <AccountMenu compact />
      </div>
    </header>
    <TraderQuestion key={drill.id} drill={drill} context={traderQuestionContext(query)} />
  </>
}
