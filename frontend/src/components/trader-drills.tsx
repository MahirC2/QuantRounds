'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { marketRounds } from '@/lib/market-making'
import { tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import { checkTraderAnswer, marketMakingHref, traderModules, type TraderDrill } from '@/lib/quant-trader'
import { useAccountProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { Button } from './ui/button'

function Drill({ drill, solved, ready, onSolve, onAttempt, bankHref }: {
  drill: TraderDrill; solved: boolean; ready: boolean; onSolve: () => void; onAttempt: () => void; bankHref?: string
}) {
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof checkTraderAnswer>>()
  const field = 'answer-' + drill.id
  const feedback = 'feedback-' + drill.id

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const verdict = checkTraderAnswer(input, drill.answer)
    setResult(verdict)
    if (verdict === 'correct') onSolve()
    else if (verdict === 'incorrect') onAttempt()
  }

  return <article className="trader-drill" aria-labelledby={drill.id}>
    <div className="trader-title-row">
      <h3 id={drill.id}>{drill.title}</h3>
      {solved && <span className="trader-solved"><CheckCircle2 size={15} aria-hidden="true" /> Correct</span>}
    </div>
    <p>{drill.question}</p>
    <form onSubmit={check}>
      <div>
        <label htmlFor={field}>Answer ({drill.unit})</label>
        <input id={field} value={input} onChange={event => { setInput(event.target.value); setResult(undefined) }}
          autoComplete="off" maxLength={20} aria-describedby={result ? feedback : undefined} />
      </div>
      <Button type="submit" variant="outline" disabled={!ready}>Check answer</Button>
    </form>
    {result && <p id={feedback} role="status" className="trader-feedback" data-verdict={result}>
      {result === 'correct' ? drill.explanation
        : result === 'invalid' ? 'Enter a number using the unit shown above.' : drill.hint}
    </p>}
    {result === 'correct' && <Link href={bankHref ?? tradingFundamentalsPlaylist.href} className="path-related">
      {bankHref ? 'Back to the question bank' : 'Back to Trading Fundamentals'} <ArrowRight size={14} aria-hidden="true" />
    </Link>}
    {result !== 'correct' && <details>
      <summary>Worked answer</summary>
      <p>{drill.explanation}</p>
    </details>}
  </article>
}

const drills = traderModules.flatMap(module => module.drills)

export function QuantTraderPath({ bankHref }: { bankHref?: string }) {
  const { ready } = useAccountProgress()
  const { solved, markDrillSolved, markDrillAttempted } = useTraderProgress()
  const count = drills.filter(drill => solved.has(drill.id)).length

  return <>
    <section className="path-hero" aria-labelledby="quant-trader-title">
      <div>
        <h1 id="quant-trader-title">Quant Trader Path</h1>
        <p>Practice calculating odds, valuing a fill, and sizing a trade. Then quote a two-sided market through a sell-off and a rebound.</p>
        <Link href={tradingFundamentalsPlaylist.href} className="path-related">
          Trading Fundamentals playlist <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <div className="path-progress">
        <div className="path-progress-heading">
          <h2>Drill progress</h2><span>{count} / {drills.length} correct</span>
        </div>
        <progress value={count} max={drills.length} aria-label="Trader drills answered correctly" />
        <p>Set your prices and sizes in a {marketRounds}-round synthetic market. Review the fills and exposure each choice creates.</p>
        <Button asChild className="justify-self-start"><Link href={marketMakingHref}>
          Open market-making simulator <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
    </section>
    {traderModules.map(({ title, lesson, drills: moduleDrills }) => <section key={title} className="path-module trader-module">
      <h2>{title}</h2>
      <p>{lesson}</p>
      <div className="trader-drills">
        {moduleDrills.map(drill => <Drill key={drill.id} drill={drill} solved={solved.has(drill.id)} ready={ready}
          bankHref={bankHref} onSolve={() => markDrillSolved(drill.id)} onAttempt={() => markDrillAttempted(drill.id)} />)}
      </div>
    </section>)}
  </>
}
