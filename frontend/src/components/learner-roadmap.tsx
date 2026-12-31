'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, ChartCandlestick, Check, ChevronDown, CodeXml, GitFork, List, Route } from 'lucide-react'
import { learnerRoadmap, type RoadmapStage, type RoadmapTrack } from '@/lib/learner-roadmap'
import { exerciseProgress } from '@/lib/learning-path'
import type { ProblemSummary } from '@/lib/problems'
import { roadmapQuestionQuery, roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { QuestionNumber } from './problem-meta'

function Stage({ stage, track, solved, query, open }: {
  stage: RoadmapStage; track: RoadmapTrack['id']; solved?: ReadonlySet<string>; query: string; open: boolean
}) {
  const count = stage.exercises.filter(exercise => solved?.has(exercise.slug)).length
  const complete = count === stage.exercises.length
  return <li className="roadmap-stage">
    <details open={open || undefined}>
      <summary>
        <span className="roadmap-stage-bullet" data-complete={complete || undefined}>
          {complete && <Check size={12} aria-hidden="true" />}
        </span>
        <span className="roadmap-stage-title">
          <strong>{stage.title}</strong>
          {stage.description && <span>{stage.description}</span>}
        </span>
        <span className="roadmap-stage-count">{solved ? `${count} / ${stage.exercises.length}` : stage.exercises.length}</span>
        <ChevronDown className="roadmap-stage-chevron" size={16} aria-hidden="true" />
      </summary>
      <ul className="roadmap-exercises" aria-label={stage.title + ' exercises'}>
        {stage.exercises.map(exercise => <li key={exercise.slug}>
          <Link href={exercise.href + query} prefetch={false}>
            <div>
              <QuestionNumber track={track} position={exercise.position} />
              <span>{exercise.title}</span>
            </div>
            {solved?.has(exercise.slug)
              ? <span className="roadmap-completed"><Check size={15} aria-hidden="true" /><span className="sr-only">Completed</span></span>
              : <ArrowRight size={15} aria-hidden="true" />}
          </Link>
        </li>)}
      </ul>
    </details>
  </li>
}

function Track({ track, solved, view, unavailable }: {
  track: RoadmapTrack; solved?: ReadonlySet<string>; view: ReturnType<typeof roadmapView>; unavailable: boolean
}) {
  const Icon = track.id === 'development' ? CodeXml : ChartCandlestick
  const query = roadmapQuestionQuery(view)
  const summary = exerciseProgress(track.stages.flatMap(stage => stage.exercises), solved ?? new Set<string>())
  return <section className="roadmap-track" data-track={track.id} aria-labelledby={'roadmap-' + track.id}>
    <div className="roadmap-track-head">
      <div className="roadmap-track-title">
        <span className="roadmap-track-icon"><Icon size={22} aria-hidden="true" /></span>
        <div><h2 id={'roadmap-' + track.id}>{track.title}</h2><p>{track.description}</p></div>
      </div>
      <div className="roadmap-track-actions">
        {solved && summary.total > 0 && <span className="roadmap-track-progress">{summary.solved} / {summary.total} completed</span>}
        {solved && summary.next ? <Link href={summary.next.href + query} prefetch={false}>
          {summary.solved ? 'Continue' : 'Start practice'} <ArrowRight size={15} aria-hidden="true" />
        </Link> : <Link href={track.href}>Open path <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </div>
    {track.stages.length ? <ol className="roadmap-stages" aria-label={track.title + ' stages'}>
      {track.stages.map((stage, index) => <Stage key={stage.id} stage={stage} track={track.id}
        solved={solved} query={query} open={view === 'list' && index === 0} />)}
    </ol> : <p className="roadmap-empty">{unavailable ? 'C++ challenges are temporarily unavailable.' : 'No exercises are published in this path yet.'}</p>}
  </section>
}

export function LearnerRoadmap({ catalog }: { catalog: ProblemSummary[] | null }) {
  const params = useSearchParams()
  const view = roadmapView(params.get('view'))
  const { ready, error } = useAccountProgress()
  const coding = useProgress(catalog ?? [])
  const trading = useTraderProgress()
  const tracks = learnerRoadmap(catalog ?? [])

  return <>
    <header className="roadmap-heading">
      <div>
        <h1>Learning roadmap</h1>
        <p>Follow the Development or Trading path and see how each exercise fits.</p>
      </div>
      <div className="roadmap-views" role="group" aria-label="Roadmap view">
        <button type="button" aria-pressed={view === 'list'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('list'))}>
          <List size={17} aria-hidden="true" /> List view
        </button>
        <button type="button" aria-pressed={view === 'tree'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('tree'))}>
          <GitFork size={17} aria-hidden="true" /> Tree view
        </button>
      </div>
    </header>
    {error && <p className="roadmap-empty" role="status">Progress is unavailable. You can still open any exercise.</p>}
    <div className="roadmap-content" data-view={view}>
      {view === 'tree' && <div className="roadmap-root"><span><Route size={18} aria-hidden="true" /> Quant interview skills</span></div>}
      <div className="roadmap-tracks" key={view}>
        {tracks.map(track => <Track key={track.id} track={track} view={view}
          solved={ready && !error ? (track.id === 'development' ? coding.solved : trading.solved) : undefined}
          unavailable={catalog === null && track.id === 'development'} />)}
      </div>
    </div>
  </>
}
