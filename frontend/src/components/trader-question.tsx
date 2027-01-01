'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react'
import { filterProblems } from '@/lib/problem-filter'
import { marketMakingHref, traderFundamentals, traderQuestionHref, type TraderDrill } from '@/lib/quant-trader'
import { traderQuestionProgress, traderQuestions } from '@/lib/question-bank'
import { useAccountProgress } from '@/lib/storage'
import { traderGrade, type TraderGrade } from '@/lib/trader-grade'
import { useTraderBookmarks, useTraderProgress } from '@/lib/trader-progress'
import type { traderQuestionContext } from '@/lib/trader-question-navigation'
import { CompanyLabels } from './company-labels'
import { Difficulty, QuestionNumber, SaveButton } from './problem-meta'
import { Button } from './ui/button'

const fundamentalsIds = new Set<string>(traderFundamentals.map(drill => drill.id))
const fundamentals = traderQuestions.filter(question => fundamentalsIds.has(question.id))

export function TraderQuestion({ drill, context }: {
  drill: TraderDrill & { topic: string }; context: ReturnType<typeof traderQuestionContext>
}) {
  const { ready, error, refresh, user, csrfToken } = useAccountProgress()
  const { solved, attempted, recordGrade } = useTraderProgress()
  const { saved, toggleSaved } = useTraderBookmarks()
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<TraderGrade['verdict']>()
  const [busy, setBusy] = useState(false)
  const [gradeError, setGradeError] = useState<'unavailable' | 'pro'>()
  const currentSlug = 'trader:' + drill.id
  const scope = context.filters
  const sequenceUnavailable = !!(scope?.status || scope?.saved) && (!ready || error)
  const questions = scope ? filterProblems(traderQuestions, scope, traderQuestionProgress(solved, attempted, saved), currentSlug)
    : context.fundamentals && fundamentalsIds.has(drill.id) ? fundamentals : traderQuestions
  const index = context.roadmap?.index ?? questions.findIndex(question => question.id === drill.id)
  const previous = questions[index - 1]
  const next = questions[index + 1]
  const previousHref = context.roadmap ? context.roadmap.previous : previous && traderQuestionHref(previous.id, context.query)
  const nextHref = context.roadmap ? context.roadmap.next : next && traderQuestionHref(next.id, context.query)
  const continueToMarket = context.query === '?from=playlist' || !!context.roadmap
  const simulatorHref = marketMakingHref + (context.roadmap?.simulatorQuery ?? '')
  const isSolved = result === 'correct' || solved.has(drill.id)
  const followUp = sequenceUnavailable ? undefined : nextHref

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || error || busy) return
    setBusy(true)
    setResult(undefined)
    setGradeError(undefined)
    try {
      const response = await fetch('/api/trading/grade', {
        method: 'POST', body: JSON.stringify({ id: drill.id, answer }), cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'X-Progress-Owner': user?.id ?? 'guest' },
        signal: AbortSignal.timeout(12_000),
      })
      if (response.status === 402) {
        setGradeError('pro')
        return
      }
      if (response.status === 401 || response.status === 403) void refresh()
      const grade = response.ok && traderGrade(await response.json())
      if (!grade) throw new Error('Trading grade unavailable')
      setResult(grade.verdict)
      await recordGrade(drill.id, grade)
    } catch {
      setGradeError('unavailable')
    } finally {
      setBusy(false)
    }
  }

  return <main className="wrap trading-question">
    <nav className="trading-question-nav" aria-label="Trading question navigation">
      <Link className="trading-question-back" href={context.backHref}>
        <ArrowLeft size={16} aria-hidden="true" /> {context.backLabel}
      </Link>
      <div className="trading-question-sequence">
        <span>{sequenceUnavailable ? (error ? 'Question list unavailable' : 'Loading questions…') : `Question ${index + 1} of ${context.roadmap?.total ?? questions.length}`}</span>
        {previousHref && !sequenceUnavailable
          ? <Button asChild variant="outline" size="icon"><Link href={previousHref} aria-label="Previous question">
            <ChevronLeft size={18} aria-hidden="true" />
          </Link></Button>
          : <Button variant="outline" size="icon" aria-label="Previous question" disabled><ChevronLeft size={18} aria-hidden="true" /></Button>}
        {followUp
          ? <Button asChild variant="outline" size="icon"><Link href={followUp} aria-label="Next question">
            <ChevronRight size={18} aria-hidden="true" />
          </Link></Button>
          : <Button variant="outline" size="icon" aria-label="Next question" disabled><ChevronRight size={18} aria-hidden="true" /></Button>}
      </div>
    </nav>

    <div className="trading-question-grid">
      <article className="trading-prompt" aria-labelledby="trading-question-title">
        <div className="trading-prompt-meta">
          <QuestionNumber track="trading" position={drill.position} />
          <span className="trading-question-topic">{drill.topic}</span>
          <Difficulty level={drill.difficulty} />
          <CompanyLabels slug={currentSlug} linkToSource />
          {isSolved ? <span className="trading-question-solved"><Check size={14} aria-hidden="true" /> Solved</span>
            : attempted.has(drill.id) && <span className="trading-question-attempted">Attempted</span>}
          <SaveButton title={drill.title} saved={saved.has(drill.id)} toggleSaved={() => toggleSaved(drill.id)} />
        </div>
        <h1 id="trading-question-title">{drill.title}</h1>
        <p>{drill.question}</p>
        <details className="trading-question-details">
          <summary><Lightbulb size={16} aria-hidden="true" /> Show hint</summary>
          <p>{drill.hint}</p>
        </details>
      </article>

      <section className="trading-answer" aria-labelledby="trading-answer-label">
        <form onSubmit={check}>
          <label id="trading-answer-label" htmlFor="trading-answer">Your answer</label>
          <div className="trading-answer-field">
            <input id="trading-answer" value={answer} readOnly={busy}
              onChange={event => { setAnswer(event.target.value); setResult(undefined); setGradeError(undefined) }}
              aria-label={'Your answer (' + drill.unit + ')'} aria-describedby="trading-answer-help"
              aria-invalid={result === 'invalid'} placeholder="Enter a number" autoComplete="off" maxLength={32} />
            <span aria-hidden="true">{drill.unit}</span>
          </div>
          <p id="trading-answer-help">
            {drill.unit === '%' ? 'Use a percentage like 25 or 25%, or a probability fraction like 1/4.'
              : 'Use a decimal or fraction in the unit shown.'}
          </p>
          <div className="trading-answer-actions">
            <Button type="submit" disabled={!ready || error || busy}>{busy ? 'Checking…' : 'Check answer'}</Button>
            <span className="trading-answer-shortcut"><kbd>Enter</kbd> to check</span>
          </div>
        </form>
        {error && <p className="trading-answer-error" role="alert">Progress is unavailable.
          {' '}<button type="button" onClick={() => void refresh()}>Retry connection</button>
        </p>}
        {gradeError && <p className="trading-answer-error" role="alert">{gradeError === 'pro'
          ? 'This question requires an active Pro subscription.'
          : 'Couldn’t check your answer. Try again.'}</p>}
        {result && <div className="trading-answer-result" data-result={result} role="status">
          <strong>{result === 'correct' ? 'Correct' : result === 'incorrect' ? 'Try again' : 'Enter a valid number'}</strong>
          <p>{result === 'correct' ? drill.explanation : result === 'incorrect' ? drill.hint
            : 'Use a decimal or a fraction with a nonzero denominator.'}</p>
        </div>}
        {result === 'correct' ? <Button asChild variant="outline" className="trading-answer-next">
          <Link href={followUp ?? (continueToMarket ? simulatorHref : context.backHref)}>
            {followUp ? 'Continue to next question' : continueToMarket ? 'Continue to simulator' : 'Return to ' + (context.filters ? 'question bank' : context.backLabel)}
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </Button> : <details className="trading-question-details">
          <summary>Worked solution</summary>
          <p>{drill.explanation}</p>
        </details>}
      </section>
    </div>
  </main>
}
