'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, ChartCandlestick, Check, ChevronDown, CodeXml, GitFork, List } from 'lucide-react'
import { learnerRoadmap, type RoadmapStage, type RoadmapTrack } from '@/lib/learner-roadmap'
import { exerciseProgress } from '@/lib/learning-path'
import type { ProblemSummary } from '@/lib/problems'
import { roadmapFlow } from '@/lib/roadmap-flow'
import { roadmapQuestionQuery, roadmapStage, roadmapTrack, roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { QuestionNumber } from './problem-meta'
import { RoadmapChart } from './roadmap-chart'

function Exercises({ stage, track, solved, query }: {
  stage: RoadmapStage; track: RoadmapTrack['id']; solved?: ReadonlySet<string>; query: string
}) {
  return <ul className="roadmap-exercises" aria-label={stage.title + ' exercises'}>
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
}

function ListStage({ stage, track, solved, open }: {
  stage: RoadmapStage; track: RoadmapTrack['id']; solved?: ReadonlySet<string>; open: boolean
}) {
  const { solved: count, total } = exerciseProgress(stage.exercises, solved ?? new Set<string>())
  return <li className="roadmap-stage">
    <details open={open || undefined}>
      <summary>
        <span className="roadmap-stage-bullet" data-complete={count === total || undefined}>
          {count === total && <Check size={12} aria-hidden="true" />}
        </span>
        <span className="roadmap-stage-title">
          <strong>{stage.title}</strong>
          {stage.description && <span>{stage.description}</span>}
        </span>
        <span className="roadmap-stage-count">{solved ? `${count} / ${total}` : total}</span>
        <ChevronDown className="roadmap-stage-chevron" size={16} aria-hidden="true" />
      </summary>
      <Exercises stage={stage} track={track} solved={solved} query={roadmapQuestionQuery('list', track, stage.id)} />
    </details>
  </li>
}

function ListTrack({ track, solved, stageId, unavailable }: {
  track: RoadmapTrack; solved?: ReadonlySet<string>; stageId?: string; unavailable: boolean
}) {
  const Icon = track.id === 'development' ? CodeXml : ChartCandlestick
  const summary = exerciseProgress(track.stages.flatMap(stage => stage.exercises), solved ?? new Set<string>())
  const expanded = track.stages.find(stage => stage.id === stageId) ?? track.stages[0]
  const nextStage = track.stages.find(stage => stage.exercises.some(exercise => exercise.slug === summary.next?.slug))
  const query = roadmapQuestionQuery('list', track.id, nextStage?.id)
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
      {track.stages.map(stage => <ListStage key={stage.id} stage={stage} track={track.id}
        solved={solved} open={stage.id === expanded?.id} />)}
    </ol> : <p className="roadmap-empty">{unavailable ? 'C++ challenges are temporarily unavailable.' : 'No exercises are published in this path yet.'}</p>}
  </section>
}

function FlowTrack({ track, solved, stageId, unavailable, select }: {
  track: RoadmapTrack; solved?: ReadonlySet<string>; stageId?: string; unavailable: boolean; select: (id: string) => void
}) {
  const completed = solved ?? new Set<string>()
  const progress = exerciseProgress(track.stages.flatMap(stage => stage.exercises), completed)
  const suggested = track.stages.find(stage => stage.exercises.some(exercise => exercise.slug === progress.next?.slug))
  const stage = track.stages.find(stage => stage.id === stageId) ?? suggested ?? track.stages[0]

  if (!stage) return <p className="roadmap-empty">{unavailable ? 'C++ challenges are temporarily unavailable.' : 'No exercises are published in this path yet.'}</p>

  const flow = roadmapFlow(track)
  const query = roadmapQuestionQuery('tree', track.id, stage.id)
  const related = flow.edges.filter(([, to]) => to === stage.id).map(([from]) => track.stages.find(item => item.id === from)?.title)
  const stageProgress = exerciseProgress(stage.exercises, completed)

  return <section className="roadmap-flow" data-track={track.id} aria-label={track.title + ' roadmap'}>
    <RoadmapChart flow={flow} selected={stage.id} suggested={suggested?.id} started={progress.solved > 0} solved={solved} select={select} />
    <section id="roadmap-topic" className="roadmap-topic" aria-labelledby="roadmap-topic-title">
      <div className="roadmap-topic-heading">
        <h2 id="roadmap-topic-title" aria-live="polite">{stage.title}</h2>
        {stage.description && <p>{stage.description}</p>}
        <div className="roadmap-topic-progress">
          <span>{solved ? `${stageProgress.solved} of ${stageProgress.total} completed`
            : `${stageProgress.total} ${stageProgress.total === 1 ? 'exercise' : 'exercises'}`}</span>
          {solved && <progress value={stageProgress.solved} max={stageProgress.total} aria-label="Topic progress" />}
        </div>
      </div>
      <Exercises stage={stage} track={track.id} solved={solved} query={query} />
      {related.length > 0 && <p className="roadmap-topic-related">Builds on {related.join(' and ')}.</p>}
      <a href="#roadmap-flowchart" className="roadmap-back-to-chart">Back to chart</a>
    </section>
  </section>
}

export function LearnerRoadmap({ catalog }: { catalog: ProblemSummary[] | null }) {
  const params = useSearchParams()
  const view = roadmapView(params.get('view'))
  const activeTrack = roadmapTrack(params.get('track'))
  const stage = roadmapStage(params.get('stage'))
  const { ready, error } = useAccountProgress()
  const coding = useProgress(catalog ?? [])
  const trading = useTraderProgress()
  const tracks = learnerRoadmap(catalog ?? [])
  const solved = ready && !error ? { development: coding.solved, trading: trading.solved } : undefined
  const focused = tracks.find(track => track.id === activeTrack) ?? tracks[0]
  const unavailable = catalog === null && focused.id === 'development'

  function selectTopic(id: string) {
    window.history.replaceState(null, '', roadmapViewHref('tree', activeTrack, id))
    if (window.matchMedia('(max-width: 900px)').matches) {
      document.getElementById('roadmap-topic')?.scrollIntoView({ block: 'start' })
    }
  }

  return <>
    <header className="roadmap-heading">
      <div>
        <h1>Learning roadmap</h1>
        <p>Follow the Development or Trading path and see how each exercise fits.</p>
      </div>
      <div className="roadmap-views" role="group" aria-label="Roadmap view">
        <button type="button" aria-pressed={view === 'list'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('list', activeTrack, stage))}>
          <List size={17} aria-hidden="true" /> List view
        </button>
        <button type="button" aria-pressed={view === 'tree'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('tree', activeTrack, stage))}>
          <GitFork size={17} aria-hidden="true" /> Tree view
        </button>
      </div>
    </header>
    {error && <p className="roadmap-empty" role="status">Progress is unavailable. You can still open any exercise.</p>}
    <div className="roadmap-paths" role="group" aria-label="Roadmap track">
      {tracks.map(track => {
        const Icon = track.id === 'development' ? CodeXml : ChartCandlestick
        const label = track.id === 'development' ? 'Development' : 'Trading'
        return <button type="button" key={track.id} aria-pressed={activeTrack === track.id}
          onClick={() => window.history.replaceState(null, '', roadmapViewHref(view, track.id, activeTrack === track.id ? stage : undefined))}>
          <Icon size={16} aria-hidden="true" /> {label}
        </button>
      })}
    </div>
    {view === 'tree'
      ? <FlowTrack key={focused.id} track={focused} solved={solved?.[focused.id]} stageId={stage} select={selectTopic} unavailable={unavailable} />
      : <ListTrack key={focused.id} track={focused} solved={solved?.[focused.id]} stageId={stage} unavailable={unavailable} />}
  </>
}
