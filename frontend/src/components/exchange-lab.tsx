'use client'

import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, ChevronLeft, RotateCcw } from 'lucide-react'
import { exchangeScenarios, replayLimitOrder } from '@/lib/exchange-lab'
import { checkTraderAnswer } from '@/lib/quant-trader'
import { useAccountProgress } from '@/lib/storage'
import { useExchangeLabProgress } from '@/lib/trader-progress'
import { ExchangeBook, exchangePrice, exchangeSize } from './exchange-book'
import { Button } from './ui/button'

type Scenario = (typeof exchangeScenarios)[number]
type ExchangeEvent = NonNullable<ReturnType<typeof replayLimitOrder>['frames'][number]['event']>

function eventDescription(event: ExchangeEvent) {
  const size = exchangeSize(event.lots) + ' BTC'
  if (event.kind === 'fill') return `${size} matched order ${event.orderId} at ${exchangePrice(event.cents)}.`
  if (event.kind === 'rest') return `${size} entered the book at ${exchangePrice(event.cents)}.`
  return `${size} canceled immediately.`
}

function Replay({ scenario, markCorrect, next }: {
  scenario: Scenario
  markCorrect: (id: string) => void
  next?: () => void
}) {
  const [answer, setAnswer] = useState('')
  const [verdict, setVerdict] = useState<ReturnType<typeof checkTraderAnswer>>()
  const [unlocked, setUnlocked] = useState(false)
  const [step, setStep] = useState(0)
  const [compare, setCompare] = useState(false)
  const original = replayLimitOrder(scenario.orders, scenario.incoming)
  const replay = compare ? replayLimitOrder(scenario.orders, { ...scenario.incoming, timeInForce: 'IOC' }) : original
  const frame = replay.frames[step]
  const lastStep = replay.frames.length - 1
  const peak = Math.max(1, ...scenario.orders.map(order => order.lots), scenario.incoming.lots)
  const active = frame.event?.kind === 'fill' ? frame.event.orderId : frame.event?.kind === 'rest' ? 'You' : undefined

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = checkTraderAnswer(answer.replace(/,/g, ''), scenario.answer(original))
    setVerdict(result)
    if (result === 'correct') {
      markCorrect(scenario.id)
      setUnlocked(true)
    }
  }

  function comparePolicy(value: boolean) {
    setCompare(value)
    setStep(0)
  }

  return <div className="exchange-workspace">
    <section className="exchange-panel exchange-book-panel" aria-labelledby="exchange-book-title">
      <div className="exchange-panel-head">
        <div><h2 id="exchange-book-title">Order book</h2><p>BTC-USD <span aria-hidden="true">·</span> Individual orders</p></div>
        <span className="exchange-data-label">Practice data</span>
      </div>
      <ExchangeBook book={frame.book} peak={peak} highlight={active} />
      <div className="exchange-fill-summary">
        <div><span>Filled</span><strong>{exchangeSize(frame.executed)} BTC</strong></div>
        <div><span>Avg. fill price</span><strong>{frame.executed ? exchangePrice(frame.weightedCents / frame.executed) : '—'}</strong></div>
        <div><span>Unfilled</span><strong>{exchangeSize(scenario.incoming.lots - frame.executed)} BTC</strong></div>
      </div>
      <progress className="exchange-volume" aria-label="Share of incoming order filled"
        max={scenario.incoming.lots} value={frame.executed} />
      <div className="exchange-replay" id="exchange-replay">
        <div className="exchange-panel-head">
          <h3>Execution replay</h3>
          {unlocked && <span className="exchange-step-counter">Event {step} of {lastStep}</span>}
        </div>
        {unlocked && scenario.incoming.timeInForce === 'GTC' && <div className="exchange-policy" role="group" aria-label="Compare time in force">
          <button type="button" aria-pressed={!compare} onClick={() => comparePolicy(false)}>GTC · Rest remainder</button>
          <button type="button" aria-pressed={compare} onClick={() => comparePolicy(true)}>IOC · Cancel remainder</button>
        </div>}
        <p className="exchange-event" role="status">
          {frame.event ? eventDescription(frame.event) : unlocked ? 'The incoming order has not reached the book.' : 'Check your prediction to unlock the replay.'}
        </p>
        {unlocked && <>
          <div className="exchange-buttons">
            <Button type="button" size="sm" variant="outline" disabled={step === 0} onClick={() => setStep(step - 1)}>
              <ChevronLeft size={15} aria-hidden="true" /> Back one event
            </Button>
            {step < lastStep
              ? <Button type="button" size="sm" onClick={() => setStep(step + 1)}>Next event <ArrowRight size={15} aria-hidden="true" /></Button>
              : <Button type="button" size="sm" onClick={() => setStep(0)}><RotateCcw size={15} aria-hidden="true" /> Replay from start</Button>}
          </div>
          {step > 0 && <ol className="exchange-tape" aria-label="Execution tape">
            {replay.frames.slice(1, step + 1).map((item, index) => item.event && <li key={index}>
              <span>{index + 1}</span>{eventDescription(item.event)}
            </li>)}
          </ol>}
        </>}
      </div>
    </section>
    <section className="exchange-panel exchange-question" aria-labelledby="exchange-scenario-title">
      <h2 id="exchange-scenario-title">{scenario.title}</h2>
      <dl className="exchange-ticket" aria-label="Incoming limit order">
        <div><dt>Incoming order</dt><dd data-side={scenario.incoming.side}>{scenario.incoming.side === 'buy' ? 'Buy limit' : 'Sell limit'}</dd></div>
        <div><dt>Limit price</dt><dd>{exchangePrice(scenario.incoming.cents)}</dd></div>
        <div><dt>Quantity</dt><dd>{exchangeSize(scenario.incoming.lots)} BTC</dd></div>
        <div><dt>Time in force</dt><dd>{scenario.incoming.timeInForce === 'GTC' ? 'GTC · Good til canceled' : 'IOC · Immediate or cancel'}</dd></div>
      </dl>
      <form onSubmit={check}>
        <p id="exchange-question">{scenario.question}</p>
        <div className="exchange-answer">
          <label className="sr-only" htmlFor="exchange-prediction">Your prediction ({scenario.unit})</label>
          <input id="exchange-prediction" inputMode="decimal" autoComplete="off" maxLength={24}
            placeholder="Enter your prediction" aria-describedby="exchange-question"
            aria-invalid={verdict === 'invalid'} value={answer}
            onChange={event => { setAnswer(event.target.value); setVerdict(undefined) }} />
          <span aria-hidden="true">{scenario.unit}</span>
        </div>
        <Button type="submit" disabled={!answer.trim()}>Check prediction</Button>
      </form>
      {verdict && <div className="exchange-feedback" role="status" data-verdict={verdict}>
        <strong>{verdict === 'correct' ? 'Correct' : verdict === 'invalid' ? 'Enter a number' : 'Try again'}</strong>
        <p>{verdict === 'correct' ? scenario.explanation : verdict === 'invalid' ? 'Use a decimal or a fraction.' : scenario.hint}</p>
      </div>}
      {!unlocked && <details className="exchange-hint"><summary>Hint</summary><p>{scenario.hint}</p></details>}
      {!unlocked && verdict === 'incorrect' && <Button type="button" size="sm" variant="outline" onClick={() => setUnlocked(true)}>Open replay</Button>}
      {verdict === 'correct' && <div className="exchange-buttons">
        <Button asChild size="sm" variant="outline"><a href="#exchange-replay">Go to replay</a></Button>
        {next && <Button type="button" size="sm" variant="outline" onClick={next}>
          Next exercise <ArrowRight size={15} aria-hidden="true" />
        </Button>}
      </div>}
    </section>
  </div>
}

function ExchangeLabSession() {
  const [selected, select] = useState(0)
  const progress = useExchangeLabProgress()
  const scenario = exchangeScenarios[selected]
  return <>
    <div className="exchange-lessons" id="exchange-exercises">
      <div className="exchange-panel-head">
        <h2>Exercises</h2>
        <span className="exchange-step-counter" role="status">{progress.count} / {exchangeScenarios.length} correct</span>
      </div>
      <div className="exchange-lesson-select" role="group" aria-label="Exchange exercises">
        {exchangeScenarios.map((item, index) => <button type="button" key={item.id} id={'exchange-exercise-' + index}
          aria-pressed={index === selected} onClick={() => select(index)}>
          <span className="exchange-lesson-number">{index + 1}</span>{item.title}
          {progress.completed.has(item.id) && <><Check size={15} aria-hidden="true" /><span className="sr-only">Completed</span></>}
        </button>)}
      </div>
    </div>
    <Replay key={scenario.id} scenario={scenario} markCorrect={progress.markCorrect}
      next={selected + 1 < exchangeScenarios.length ? () => {
        select(selected + 1)
        document.getElementById('exchange-exercise-' + (selected + 1))?.focus()
      } : undefined} />
  </>
}

export function ExchangeLab() {
  const { user } = useAccountProgress()
  return <ExchangeLabSession key={user?.id ?? 'guest'} />
}
