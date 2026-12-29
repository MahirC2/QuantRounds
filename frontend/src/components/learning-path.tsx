'use client'

import Link from 'next/link'
import { ArrowDown, ArrowRight, CheckCircle2, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { assessmentHref } from '@/lib/assessment'
import { hrtPrepHref } from '@/lib/hrt-prep'
import { pathProblemHref, pathProgress, type PathModule } from '@/lib/learning-path'
import { statusOf, type Progress } from '@/lib/problem-filter'
import type { ProblemSummary } from '@/lib/problems'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { TopicIcon } from './catalog'
import { Difficulty } from './problem-meta'
import { Button } from './ui/button'

export function PracticeProgress({ summary, ready, error, sequence, completion = 'Path complete' }: {
  summary: ReturnType<typeof pathProgress>
  ready: boolean
  error: boolean
  sequence?: string
  completion?: string
}) {
  return <div className="path-progress">
    <div className="path-progress-heading">
      <h2>Your progress</h2>
      {ready && !error && summary.total > 0 && <span>{summary.solved} / {summary.total} solved</span>}
    </div>
    {!ready ? <p role="status">Loading progress…</p>
      : error ? <p>Progress is unavailable. You can still open any exercise below.</p>
      : summary.total === 0 ? <p>No exercises are available right now.</p>
      : <>
        <progress value={summary.solved} max={summary.total} aria-label="Problems solved" />
        {summary.next ? <div className="path-continue">
          <div><span>Next exercise</span><strong>{summary.next.title}</strong></div>
          <Button asChild><Link href={pathProblemHref(summary.next.slug, sequence)} prefetch={false}>
            Continue <ArrowRight size={16} aria-hidden="true" />
          </Link></Button>
        </div> : <p className="path-complete"><CheckCircle2 size={17} aria-hidden="true" /> {completion}</p>}
      </>}
  </div>
}

export function PracticeModule({ id, title, topic, problems, progress, sequence, children }: {
  id: string
  title: string
  topic: string
  problems: ProblemSummary[]
  progress?: Progress
  sequence?: string
  children: ReactNode
}) {
  const solvedCount = problems.filter(problem => progress?.solved.has(problem.slug)).length
  return <section id={id} className="path-module" aria-labelledby={id + '-title'}>
    <div className="path-module-heading">
      <TopicIcon topic={topic} />
      <h2 id={id + '-title'}>{title}</h2>
      {progress && problems.length > 0 && <span>{solvedCount} / {problems.length} solved</span>}
    </div>
    <div className="path-module-body">
      <div className="path-lesson">{children}</div>
      {problems.length ? <ol className="path-exercises" aria-label={title + ' exercises'}>
        {problems.map(problem => {
          const status = progress && statusOf(problem.slug, progress)
          return <li key={problem.slug}>
            <Link href={pathProblemHref(problem.slug, sequence)} prefetch={false}>
              <div>
                <h3>{problem.title}</h3>
                <div className="path-exercise-meta">
                  <Difficulty level={problem.difficulty} />
                  {status && status !== 'Not started' && <span data-status={status}>{status}</span>}
                </div>
              </div>
              {status === 'Solved' ? <CheckCircle2 className="path-solved-icon" size={18} aria-hidden="true" />
                : <ChevronRight className="path-row-arrow" size={18} aria-hidden="true" />}
            </Link>
          </li>
        })}
      </ol> : <p className="path-empty">No exercises are currently available in this module.</p>}
    </div>
  </section>
}

export function PracticeJumpLinks({ modules, label = 'Path modules' }: {
  modules: readonly { id: string; title: string }[]
  label?: string
}) {
  return <nav className="path-jump" aria-label={label}>
    {modules.map(({ id, title }) => <a key={id} href={'#' + id}>{title} <ArrowDown size={14} aria-hidden="true" /></a>)}
  </nav>
}

export function QuantDeveloperPath({ modules }: { modules: PathModule[] }) {
  const { ready, error } = useAccountProgress()
  const progress = useProgress(modules.flatMap(module => module.problems))

  return <div className="wrap learning-path">
    <section className="path-hero" aria-labelledby="path-title">
      <div>
        <h1 id="path-title">Quant Developer Path</h1>
        <p>Learn how trading systems handle data, manage orders, and respond under tight latency constraints. Apply each lesson in the C++ editor.</p>
        <div className="flex flex-wrap gap-x-5">
          <Link href={assessmentHref} className="path-related">
            Timed coding assessment <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link href={hrtPrepHref} className="path-related">
            HRT software engineering prep <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
      <PracticeProgress summary={pathProgress(modules, progress.solved)} ready={ready} error={error} />
    </section>
    <PracticeJumpLinks modules={modules} />
    {modules.map(({ lesson, ...section }) => <PracticeModule key={section.id} {...section}
      progress={ready && !error ? progress : undefined}>
      <h3>{lesson.title}</h3>
      <p>{lesson.concept}</p>
      <p className="path-example">{lesson.example}</p>
    </PracticeModule>)}
  </div>
}
