'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { exerciseProgress, learnHref } from '@/lib/learning-path'
import {
  marketDataRecoveryExercises, marketDataRecoveryPlaylist, tradingFundamentalsExercises, tradingFundamentalsPlaylist, type PlaylistStep,
} from '@/lib/practice-playlists'
import type { ProblemSummary } from '@/lib/problems'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { BankNotice } from './bank-notice'
import { QuestionNumber } from './problem-meta'
import { Button } from './ui/button'

function PracticePlaylist({ playlist, steps, solved }: {
  playlist: typeof marketDataRecoveryPlaylist; steps: readonly PlaylistStep[]; solved: ReadonlySet<string>
}) {
  const { ready, error } = useAccountProgress()
  const showProgress = ready && !error
  const { total, next, solved: count } = exerciseProgress(steps, solved)

  return <>
    <Link href={learnHref} className="path-related path-back"><ArrowLeft size={15} aria-hidden="true" /> Learn</Link>
    <section className="path-hero" aria-labelledby="playlist-title">
      <div>
        <Link className="learn-playlist-role" href={playlist.roleHref}>{playlist.role}</Link>
        <h1 id="playlist-title">{playlist.title}</h1>
        <p>{playlist.description}</p>
      </div>
      <div className="path-progress">
        <div className="path-progress-heading">
          <h2>Your progress</h2>
          {showProgress && total > 0 && <span>{count} / {total} completed</span>}
        </div>
        {!ready ? <p role="status">Loading progress…</p>
          : error ? <p>Progress is unavailable. Open any exercise below.</p>
          : total === 0 ? <p>No exercises are available right now.</p>
          : <>
            <progress value={count} max={total} aria-label="Playlist exercises completed" />
            {next ? <div className="path-continue">
              <div><span>Next exercise</span><strong>{next.title}</strong></div>
              <Button asChild><Link href={next.href} prefetch={false}>
                {count === 0 ? 'Start playlist' : 'Continue playlist'} <ArrowRight size={15} aria-hidden="true" />
              </Link></Button>
            </div> : <p className="path-complete"><CheckCircle2 size={17} aria-hidden="true" /> Playlist complete</p>}
          </>}
      </div>
    </section>
    {total > 0 && <section className="path-module learn-steps" aria-labelledby="playlist-exercises-title">
      <h2 id="playlist-exercises-title">Exercises</h2>
      <ol aria-label={playlist.title + ' exercises'}>
        {steps.map(step => <li key={step.slug}>
          <Link href={step.href} prefetch={false}>
            <div><QuestionNumber track={step.track} position={step.position} /><h3>{step.title}</h3><p>{step.description}</p></div>
            {showProgress && solved.has(step.slug)
              ? <span className="learn-step-done"><CheckCircle2 size={16} aria-hidden="true" /> Completed</span>
              : <ArrowRight size={17} aria-hidden="true" />}
          </Link>
        </li>)}
      </ol>
    </section>}
  </>
}

export function MarketDataRecoveryPlaylist({ catalog }: { catalog: ProblemSummary[] | null }) {
  const steps = marketDataRecoveryExercises(catalog ?? [])
  const { solved } = useProgress(steps)
  return catalog ? <PracticePlaylist playlist={marketDataRecoveryPlaylist} steps={steps} solved={solved} />
    : <>
      <Link href={learnHref} className="path-related path-back"><ArrowLeft size={15} aria-hidden="true" /> Learn</Link>
      <BankNotice unavailable />
    </>
}

export function TradingFundamentalsPlaylist() {
  const { solved } = useTraderProgress()
  return <PracticePlaylist playlist={tradingFundamentalsPlaylist} steps={tradingFundamentalsExercises} solved={solved} />
}
