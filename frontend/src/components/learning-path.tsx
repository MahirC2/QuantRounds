'use client'

import Link from 'next/link'
import { ArrowDown, ArrowRight, CheckCircle2, ChevronRight } from 'lucide-react'
import { pathProblemHref, pathProgress, type PathModule } from '@/lib/learning-path'
import { statusOf } from '@/lib/problem-filter'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { TopicIcon } from './catalog'
import { Difficulty } from './problem-meta'
import { Button } from './ui/button'

export function QuantDeveloperPath({ modules }: { modules: PathModule[] }) {
  const { ready, error } = useAccountProgress()
  const progress = useProgress(modules.flatMap(module => module.problems))
  const { next, solved, total } = pathProgress(modules, progress.solved)
  const progressAvailable = ready && !error

  return <div className="wrap learning-path">
    <section className="path-hero" aria-labelledby="path-title">
      <div>
        <h1 id="path-title">Quant Developer Path</h1>
        <p>Learn how trading systems handle data, manage orders, and respond under tight latency constraints. Apply each lesson in the C++ editor.</p>
      </div>
      <div className="path-progress">
        <div className="path-progress-heading">
          <h2>Your progress</h2>
          {progressAvailable && total > 0 && <span>{solved} / {total} solved</span>}
        </div>
        {!ready ? <p role="status">Loading progress…</p>
          : error ? <p>Progress is unavailable. You can still open any exercise below.</p>
          : total === 0 ? <p>No exercises are available right now.</p>
          : <>
            <progress value={solved} max={total} aria-label="Problems solved" />
            {next ? <div className="path-continue">
              <div><span>Next exercise</span><strong>{next.title}</strong></div>
              <Button asChild><Link href={pathProblemHref(next.slug)} prefetch={false}>
                Continue <ArrowRight size={16} aria-hidden="true" />
              </Link></Button>
            </div> : <p className="path-complete"><CheckCircle2 size={17} aria-hidden="true" /> Path complete</p>}
          </>}
      </div>
    </section>

    <nav className="path-jump" aria-label="Path modules">
      {modules.map(module => <a key={module.id} href={'#' + module.id}>
        {module.title} <ArrowDown size={14} aria-hidden="true" />
      </a>)}
    </nav>

    {modules.map(({ id, title, topic, lesson, problems }) => {
      const solvedCount = problems.filter(problem => progress.solved.has(problem.slug)).length
      return <section key={id} id={id} className="path-module" aria-labelledby={id + '-title'}>
        <div className="path-module-heading">
          <TopicIcon topic={topic} />
          <h2 id={id + '-title'}>{title}</h2>
          {progressAvailable && problems.length > 0 && <span>{solvedCount} / {problems.length} solved</span>}
        </div>
        <div className="path-module-body">
          <div className="path-lesson">
            <h3>{lesson.title}</h3>
            <p>{lesson.concept}</p>
            <p className="path-example">{lesson.example}</p>
          </div>
          {problems.length ? <ol className="path-exercises" aria-label={title + ' exercises'}>
            {problems.map(problem => {
              const status = progressAvailable ? statusOf(problem.slug, progress) : undefined
              return <li key={problem.slug}>
                <Link href={pathProblemHref(problem.slug)} prefetch={false}>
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
    })}
  </div>
}
