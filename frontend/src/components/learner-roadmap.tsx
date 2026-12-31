'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowRight, ChartCandlestick, Check, ChevronDown, CodeXml, GitFork, List } from 'lucide-react'
import { learnerRoadmap, roadmapSequence, type RoadmapStage, type RoadmapTrack } from '@/lib/learner-roadmap'
import { exerciseProgress } from '@/lib/learning-path'
import type { ProblemSummary } from '@/lib/problems'
import { marketMakingId } from '@/lib/quant-trader'
import { roadmapFlow } from '@/lib/roadmap-flow'
import { roadmapPage, roadmapPageSize, roadmapQuestionQuery, roadmapStage, roadmapTrack, roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { QuestionNumber } from './problem-meta'
import { RoadmapChart } from './roadmap-chart'

const countFormat = new Intl.NumberFormat('en-US')

function Exercises({ stage, track, solved, view, page, changePage }: {
  stage: RoadmapStage; track: RoadmapTrack['id']; solved?: ReadonlySet<string>
  view: 'list' | 'tree'; page: number; changePage: (page: number) => void
}) {
  const pages = Math.ceil(stage.exercises.length / roadmapPageSize)
  const currentPage = Math.min(page, pages)
  const start = (currentPage - 1) * roadmapPageSize
  const query = roadmapQuestionQuery(view, track, stage.id, currentPage)
  return <>
    {pages > 1 && <label className="roadmap-page">
      <span className="sr-only">{stage.title} exercise page</span>
      <select value={currentPage} onChange={event => changePage(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, index) => <option key={index + 1} value={index + 1}>
          Page {index + 1} of {pages}
        </option>)}
      </select>
    </label>}
    <ul className="roadmap-exercises" aria-label={stage.title + ' exercises'}>
      {stage.exercises.slice(start, start + roadmapPageSize).map(exercise => <li key={exercise.slug}>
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
  </>
}

function ListStage({ stage, track, solved, open, page, select }: {
  stage: RoadmapStage; track: RoadmapTrack['id']; solved?: ReadonlySet<string>; open: boolean
  page: number; select: (id: string, page?: number) => void
}) {
  const { solved: count, total } = exerciseProgress(stage.exercises, solved ?? new Set<string>())
  return <li className="roadmap-stage">
    <details open={open || undefined}>
      <summary onClick={event => {
        if (!open) {
          event.preventDefault()
          select(stage.id)
        }
      }}>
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
      {open && <Exercises stage={stage} track={track} solved={solved} view="list" page={page}
        changePage={page => select(stage.id, page)} />}
    </details>
  </li>
}

function ListTrack({ track, solved, stageId, unavailable, page, select }: {
  track: RoadmapTrack; solved?: ReadonlySet<string>; stageId?: string; unavailable: boolean
  page: number; select: (id: string, page?: number) => void
}) {
  const Icon = track.id === 'development' ? CodeXml : ChartCandlestick
  const sequence = roadmapSequence(track)
  const summary = exerciseProgress(sequence.filter(exercise => exercise.slug !== marketMakingId), solved ?? new Set<string>())
  const expanded = track.stages.find(stage => stage.id === stageId) ?? track.stages[0]
  const next = sequence.find(exercise => !solved?.has(exercise.slug))
  return <section className="roadmap-track" data-track={track.id} aria-labelledby={'roadmap-' + track.id}>
    <div className="roadmap-track-head">
      <div className="roadmap-track-title">
        <span className="roadmap-track-icon"><Icon size={22} aria-hidden="true" /></span>
        <div><h2 id={'roadmap-' + track.id}>{track.title}</h2><p>{track.description}</p></div>
      </div>
      <div className="roadmap-track-actions">
        {solved && summary.total > 0 && <span className="roadmap-track-progress">
          {countFormat.format(summary.solved)} / {countFormat.format(summary.total)} questions completed
        </span>}
        {solved && next ? <Link href={next.href + roadmapQuestionQuery('list', track.id, next.stage, next.page)} prefetch={false}>
          {summary.solved ? 'Continue' : 'Start practice'} <ArrowRight size={15} aria-hidden="true" />
        </Link> : <Link href={track.href}>Open path <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
    </div>
    {track.stages.length ? <ol className="roadmap-stages" aria-label={track.title + ' stages'}>
      {track.stages.map(stage => <ListStage key={stage.id} stage={stage} track={track.id}
        solved={solved} open={stage.id === expanded?.id} page={page} select={select} />)}
    </ol> : <p className="roadmap-empty">{unavailable ? 'C++ challenges are temporarily unavailable.' : 'No exercises are published in this path yet.'}</p>}
  </section>
}

function FlowTrack({ track, solved, stageId, unavailable, page, select }: {
  track: RoadmapTrack; solved?: ReadonlySet<string>; stageId?: string; unavailable: boolean
  page: number; select: (id: string, page?: number) => void
}) {
  const completed = solved ?? new Set<string>()
  const progress = exerciseProgress(track.stages.flatMap(stage => stage.exercises), completed)
  const suggested = track.stages.find(stage => stage.exercises.some(exercise => exercise.slug === progress.next?.slug))
  const stage = track.stages.find(stage => stage.id === stageId) ?? suggested ?? track.stages[0]

  if (!stage) return <p className="roadmap-empty">{unavailable ? 'C++ challenges are temporarily unavailable.' : 'No exercises are published in this path yet.'}</p>

  const flow = roadmapFlow(track)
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
      <Exercises stage={stage} track={track.id} solved={solved} view="tree" page={page}
        changePage={page => select(stage.id, page)} />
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
  const page = stage ? roadmapPage(params.get('page')) : 1
  const { ready, error } = useAccountProgress()
  const coding = useProgress(catalog ?? [])
  const trading = useTraderProgress()
  const tracks = learnerRoadmap(catalog ?? [])
  const solved = ready && !error ? { development: coding.solved, trading: trading.solved } : undefined
  const focused = tracks.find(track => track.id === activeTrack) ?? tracks[0]
  const unavailable = catalog === null && focused.id === 'development'

  function selectTopic(id: string, newPage = 1) {
    window.history.replaceState(null, '', roadmapViewHref(view, activeTrack, id, newPage))
    if (view === 'tree' && id !== stage && window.matchMedia('(max-width: 900px)').matches) {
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
        <button type="button" aria-pressed={view === 'list'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('list', activeTrack, stage, page))}>
          <List size={17} aria-hidden="true" /> List view
        </button>
        <button type="button" aria-pressed={view === 'tree'} onClick={() => window.history.replaceState(null, '', roadmapViewHref('tree', activeTrack, stage, page))}>
          <GitFork size={17} aria-hidden="true" /> Tree view
        </button>
      </div>
    </header>
    {error && <p className="roadmap-empty" role="status">Progress is unavailable. You can still open any exercise.</p>}
    <div className="roadmap-paths" role="group" aria-label="Roadmap track">
      {tracks.map(track => {
        const Icon = track.id === 'development' ? CodeXml : ChartCandlestick
        const label = track.id === 'development' ? 'Development' : 'Trading'
        const total = track.stages.reduce((count, stage) => count + stage.exercises.filter(exercise => exercise.slug !== marketMakingId).length, 0)
        return <button type="button" key={track.id} aria-pressed={activeTrack === track.id}
          onClick={() => {
            if (activeTrack !== track.id) window.history.replaceState(null, '', roadmapViewHref(view, track.id))
          }}>
          <Icon size={16} aria-hidden="true" /> {label}
          {total > 0 && <span className="roadmap-path-count" aria-hidden="true">{countFormat.format(total)}</span>}
        </button>
      })}
    </div>
    {view === 'tree'
      ? <FlowTrack key={focused.id} track={focused} solved={solved?.[focused.id]} stageId={stage} page={page} select={selectTopic} unavailable={unavailable} />
      : <ListTrack key={focused.id} track={focused} solved={solved?.[focused.id]} stageId={stage} page={page} select={selectTopic} unavailable={unavailable} />}
  </>
}
