'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react'
import { filterProblems } from '@/lib/problem-filter'
import { checkTraderAnswer, marketMakingHref, traderQuestionHref, type TraderDrill } from '@/lib/quant-trader'
import { traderQuestionProgress, traderQuestions } from '@/lib/question-bank'
import { useAccountProgress } from '@/lib/storage'
import { useTraderBookmarks, useTraderProgress } from '@/lib/trader-progress'
import type { traderQuestionContext } from '@/lib/trader-question-navigation'
import { QuestionNumber, SaveButton } from './problem-meta'
import { Button } from './ui/button'

export function TraderQuestion({ drill, context }: {
  drill: TraderDrill & { topic: string }; context: ReturnType<typeof traderQuestionContext>
}) {
  const { ready, error, refresh } = useAccountProgress()
  const { solved, attempted, markDrillSolved, markDrillAttempted } = useTraderProgress()
  const { saved, toggleSaved } = useTraderBookmarks()
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<ReturnType<typeof checkTraderAnswer>>()
  const currentSlug = 'trader:' + drill.id
  const scope = context.filters
  const sequenceUnavailable = !!(scope?.status || scope?.saved) && (!ready || error)
  const questions = scope ? filterProblems(traderQuestions, scope, traderQuestionProgress(solved, attempted, saved), currentSlug) : traderQuestions
  const index = questions.findIndex(question => question.id === drill.id)
  const previous = questions[index - 1]
  const next = questions[index + 1]
  const nextHref = next ? traderQuestionHref(next.id, context.query) : undefined
  const continueToMarket = context.query === '?from=playlist' || context.query.startsWith('?from=roadmap')
  const simulatorHref = context.query.startsWith('?from=roadmap') ? marketMakingHref + context.query : marketMakingHref
  const isSolved = result === 'correct' || solved.has(drill.id)
  const followUp = sequenceUnavailable ? undefined : nextHref

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || error) return
    const verdict = checkTraderAnswer(answer, drill.answer, drill.unit)
    setResult(verdict)
    if (verdict === 'correct') markDrillSolved(drill.id)
    else if (verdict === 'incorrect') markDrillAttempted(drill.id)
  }

  return <main className="wrap trading-question">
    <nav className="trading-question-nav" aria-label="Trading question navigation">
      <Link className="trading-question-back" href={context.backHref}>
        <ArrowLeft size={16} aria-hidden="true" /> {context.backLabel}
      </Link>
      <div className="trading-question-sequence">
        <span>{sequenceUnavailable ? (error ? 'Question list unavailable' : 'Loading questions…') : `Question ${index + 1} of ${questions.length}`}</span>
        {previous && !sequenceUnavailable
          ? <Button asChild variant="outline" size="icon"><Link href={traderQuestionHref(previous.id, context.query)} aria-label="Previous question">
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
            <input id="trading-answer" value={answer} onChange={event => { setAnswer(event.target.value); setResult(undefined) }}
              aria-label={'Your answer (' + drill.unit + ')'} aria-describedby="trading-answer-help"
              aria-invalid={result === 'invalid'} placeholder="Enter a number" autoComplete="off" maxLength={32} />
            <span aria-hidden="true">{drill.unit}</span>
          </div>
          <p id="trading-answer-help">
            {drill.unit === '%' ? 'Use a percentage like 25 or 25%, or a probability fraction like 1/4.'
              : 'Use a decimal or fraction in the unit shown.'}
          </p>
          <div className="trading-answer-actions">
            <Button type="submit" disabled={!ready || error}>Check answer</Button>
            <span className="trading-answer-shortcut"><kbd>Enter</kbd> to check</span>
          </div>
        </form>
        {error && <p className="trading-answer-error" role="alert">Progress is unavailable.
          {' '}<button type="button" onClick={() => void refresh()}>Retry connection</button>
        </p>}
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
