'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Clock, CloudUpload, CodeXml, FileText, Play, Square } from 'lucide-react'
import {
  assessmentMinutes, assessmentStorageKey, clockLabel, newAttempt, readAttempt, timeRemaining, updateAttempt,
  type AssessmentAttempt, type AssessmentProblem, type AssessmentSlug,
} from '@/lib/assessment'
import { pathHref } from '@/lib/learning-path'
import { createRunner } from '@/lib/runner'
import { enqueue, pollSubmission, SubmissionFailure } from '@/lib/submit-client'
import { pending } from '@/lib/submissions'
import { useAccountProgress, useLocalValue, useProblemFlags } from '@/lib/storage'
import { ProblemDescription } from './instructions'
import { Difficulty } from './problem-meta'
import { SubmissionPanel, submissionErrorMessage } from './submission'
import { TestCases } from './test-cases'
import { Button } from './ui/button'

const CodeEditor = dynamic(() => import('./code-editor'), { ssr: false })

type SaveAttempt = (update: (attempt: AssessmentAttempt) => AssessmentAttempt) => void
type SendError = { slug: AssessmentSlug; status: number }
type Answer = NonNullable<AssessmentAttempt['answers'][AssessmentSlug]>

function changeAnswer(attempt: AssessmentAttempt, slug: AssessmentSlug, patch: Partial<Answer>) {
  return { ...attempt, answers: { ...attempt.answers, [slug]: { ...attempt.answers[slug], ...patch } } }
}

function failureStatus(error: unknown) {
  return error instanceof SubmissionFailure ? error.status : 503
}

function TrackReceipt({ id, slug, save, onError }: {
  id: string
  slug: AssessmentSlug
  save: SaveAttempt
  onError: (id: string, status: number) => void
}) {
  const { markAccepted, markAttempted } = useProblemFlags(slug)
  useEffect(() => {
    const task = new AbortController()
    void pollSubmission(slug, id, task.signal, view => {
      save(attempt => {
        const previous = attempt.answers[slug]?.submission
        return previous?.view.id === id
          ? changeAnswer(attempt, slug, { submission: { ...previous, view } })
          : attempt
      })
      if (view.status === 'ACCEPTED') markAccepted(view.finishedAt)
      else if (!pending(view) && view.status !== 'GRADER_ERROR') markAttempted()
    }).catch(error => {
      if (!task.signal.aborted) onError(id, failureStatus(error))
    })
    return () => task.abort()
  }, [id, slug, save, markAccepted, markAttempted, onError])
  return null
}

export function CodingAssessment({ problems }: { problems: AssessmentProblem[] }) {
  const { ready, error, user, refresh } = useAccountProgress()
  return <div className="wrap assessment">
    <Link className="path-related path-back" href={pathHref}>
      <ArrowLeft size={15} aria-hidden="true" /> Quant Developer Path
    </Link>
    {!ready ? <p role="status">Loading assessment…</p>
      : error ? <div className="assessment-card" role="alert">
        <h1>Assessment unavailable</h1>
        <p>Your saved round will be available when your account reconnects.</p>
        <Button onClick={() => void refresh()}>Retry</Button>
      </div>
      : <AttemptSession key={user?.id ?? 'guest'} owner={user?.id ?? 'guest'} problems={problems} />}
  </div>
}

function AttemptSession({ owner, problems }: { owner: string; problems: AssessmentProblem[] }) {
  const [value, setValue] = useLocalValue(assessmentStorageKey, '')
  const attempt = useMemo(() => readAttempt(value), [value])
  const attemptId = attempt?.id
  const [now, setNow] = useState(() => Date.now())
  const [sending, setSending] = useState<AssessmentSlug>()
  const [sendError, setSendError] = useState<SendError>()
  const [pollErrors, setPollErrors] = useState<Record<string, number>>({})
  const request = useRef<AbortController | null>(null)
  const confirmFinish = useRef<HTMLDialogElement>(null)
  const confirmRestart = useRef<HTMLDialogElement>(null)
  const live = !!attempt && timeRemaining(attempt, now) > 0
  const save = useCallback<SaveAttempt>(update => {
    if (attemptId) setValue(previous => updateAttempt(previous, attemptId, update))
  }, [attemptId, setValue])
  const reportPollError = useCallback((id: string, status: number) => {
    setPollErrors(errors => ({ ...errors, [id]: status }))
  }, [])

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!live) return
    const update = () => setNow(Date.now())
    const timer = window.setInterval(update, 250)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [live])

  function start() {
    const startedAt = Date.now()
    const id = crypto.randomUUID()
    setNow(startedAt)
    setSendError(undefined)
    setPollErrors({})
    setValue(previous => {
      const current = readAttempt(previous)
      return current && timeRemaining(current, startedAt) > 0 ? previous : JSON.stringify(newAttempt(id, startedAt))
    })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  if (!attempt) return <section className="assessment-intro">
    <div>
      <h1>Quant Developer Coding Assessment</h1>
      <p>Work through an exchange-feed problem and an order-book problem under one shared clock.</p>
    </div>
    <div className="assessment-card assessment-rules">
      <h2>Before you start</h2>
      <dl>
        <div><dt>Time limit</dt><dd>{assessmentMinutes} min</dd></div>
        <div><dt>Problems</dt><dd>{problems.length}</dd></div>
        <div><dt>Language</dt><dd>C++20</dd></div>
      </dl>
      <ul>
        <li>Run public tests and submit each solution before time runs out. Unsubmitted drafts are available to review.</li>
        <li>The clock keeps running if you reload or leave. This round and its drafts are saved in this browser.</li>
        <li>Grader verdicts appear after you finish or time expires.</li>
      </ul>
      <Button onClick={start}>Start assessment <ArrowRight size={16} aria-hidden="true" /></Button>
    </div>
  </section>

  const problem = problems.find(item => item.slug === attempt.selected) ?? problems[0]
  const answers = attempt.answers
  const code = answers[problem.slug]?.draft ?? problem.starter
  const receipts = problems.flatMap(({ slug }) => {
    const view = answers[slug]?.submission?.view
    return view ? [{ slug, view }] : []
  })
  const waiting = receipts.some(({ view }) => pending(view) && !pollErrors[view.id])

  function checkStatus(id: string) {
    setPollErrors(errors => {
      const next = { ...errors }
      delete next[id]
      return next
    })
  }

  function edit(value: string) {
    save(current => timeRemaining(current, Date.now()) > 0
      ? changeAnswer(current, problem.slug, { draft: value })
      : current)
  }

  async function submit() {
    if (!attempt || !timeRemaining(attempt, Date.now()) || request.current || waiting || !code.trim()) return
    const task = new AbortController()
    request.current = task
    const slug = problem.slug
    setSending(slug)
    setSendError(undefined)
    try {
      const view = await enqueue(slug, code, task.signal, owner)
      if (task.signal.aborted) return
      save(current => changeAnswer(current, slug, { submission: { source: code, view } }))
    } catch (error) {
      if (!task.signal.aborted) setSendError({ slug, status: failureStatus(error) })
    } finally {
      if (request.current === task) {
        request.current = null
        if (!task.signal.aborted) setSending(undefined)
      }
    }
  }

  function finish() {
    const finishedAt = Date.now()
    setNow(finishedAt)
    save(current => timeRemaining(current, finishedAt) > 0
      ? { ...current, finishedAt: Math.max(current.startedAt, finishedAt) }
      : current)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return <>
    {receipts.map(({ slug, view }) => pending(view) && !pollErrors[view.id] &&
      <TrackReceipt key={view.id} slug={slug} id={view.id} save={save} onError={reportPollError} />)}
    {live ? <>
      <div className="assessment-toolbar">
        <div>
          <h1>Quant Developer Coding Assessment</h1>
          <p>{receipts.length} / {problems.length} submitted</p>
        </div>
        <div className="assessment-time-actions">
          <div role="timer" aria-label="Time remaining" data-low={timeRemaining(attempt, now) <= 5 * 60_000}>
            <Clock size={17} aria-hidden="true" /> {clockLabel(timeRemaining(attempt, now))}
          </div>
          <Button variant="outline" onClick={() => confirmFinish.current?.showModal()}>Finish assessment</Button>
        </div>
      </div>
      <nav className="assessment-problems" aria-label="Assessment problems">
        {problems.map((item, index) => <button type="button" key={item.slug} aria-pressed={problem.slug === item.slug}
          onClick={() => save(current => timeRemaining(current, Date.now()) > 0 ? { ...current, selected: item.slug } : current)}>
          <span>{index + 1}. {item.title}</span>
          <span>{answers[item.slug]?.submission ? 'Submitted' : 'Unsubmitted'}</span>
        </button>)}
      </nav>
      {Object.keys(pollErrors).length > 0 && receipts.some(({ view }) => pollErrors[view.id]) &&
        <div className="assessment-notice" role="status">Couldn’t check grading status.
          {receipts.filter(({ view }) => pollErrors[view.id]).map(({ view }) =>
            <Button key={view.id} size="sm" variant="outline" onClick={() => checkStatus(view.id)}>Check status</Button>)}
        </div>}
      <AssessmentEditor key={problem.slug} problem={problem} code={code} edit={edit} submit={() => void submit()}
        waiting={waiting} sending={sending} receipt={answers[problem.slug]?.submission}
        error={sendError?.slug === problem.slug ? sendError.status : undefined} />
      <dialog ref={confirmFinish} className="assessment-dialog" aria-labelledby="finish-assessment-title">
        <h2 id="finish-assessment-title">Finish this assessment?</h2>
        <p>{receipts.length} of {problems.length} solutions submitted. Finishing ends the clock and opens your review.</p>
        <form method="dialog">
          <Button variant="outline" autoFocus>Keep working</Button>
          <Button onClick={finish}>Finish and review</Button>
        </form>
      </dialog>
    </> : <>
      <AssessmentReview problems={problems} attempt={attempt} retry={checkStatus} sending={sending}
        pollErrors={pollErrors} sendError={sendError} restart={() => confirmRestart.current?.showModal()} />
      <dialog ref={confirmRestart} className="assessment-dialog" aria-labelledby="restart-assessment-title">
        <h2 id="restart-assessment-title">Start a new assessment?</h2>
        <p>A new round replaces this browser’s assessment review and drafts.</p>
        <form method="dialog">
          <Button variant="outline" autoFocus>Keep review</Button>
          <Button onClick={start}>Start new round</Button>
        </form>
      </dialog>
    </>}
  </>
}

function AssessmentEditor({ problem, code, edit, submit, waiting, sending, receipt, error }: {
  problem: AssessmentProblem
  code: string
  edit: (source: string) => void
  submit: () => void
  waiting: boolean
  sending?: AssessmentSlug
  receipt?: Answer['submission']
  error?: number
}) {
  const [runner] = useState(createRunner)
  const [status, setStatus] = useState('')
  const [selected, select] = useState(0)
  const [result, setResult] = useState<{ source: string; outputs?: string[]; error?: string }>()
  const current = result?.source === code ? result : undefined
  useEffect(() => () => runner.dispose(), [runner])

  async function run() {
    setResult(undefined)
    if (window.matchMedia('(max-width: 760px)').matches) {
      document.getElementById('test-cases')?.scrollIntoView({ block: 'start' })
    }
    try {
      const outputs = await runner.run(code, problem.cases, setStatus)
      select(Math.max(0, problem.cases.findIndex((test, i) => outputs[i] !== test.expected)))
      setResult({ source: code, outputs })
    } catch (reason) {
      setResult({ source: code, error: reason instanceof Error ? reason.message : 'Unable to run tests.' })
    } finally {
      setStatus('')
    }
  }

  const submitted = receipt?.source
  const graderFailed = receipt?.view.status === 'GRADER_ERROR'
  const changedSinceSubmit = submitted !== undefined && submitted !== code
  return <>
    <div className="assessment-editor-actions">
      <p aria-live="polite">
        {sending ? 'Sending submission…' : waiting ? 'A submission is grading. You can keep working.'
          : graderFailed ? 'The grader could not finish. You can submit again.'
          : changedSinceSubmit ? 'This draft has changes since your last submission.'
          : submitted !== undefined ? 'Solution submitted for review.' : 'Drafts are saved in this browser.'}
      </p>
      <div>
        {status ? <Button variant="outline" onClick={() => runner.dispose()}><Square size={15} aria-hidden="true" /> Stop</Button>
          : <Button variant="outline" disabled={!code.trim()} onClick={() => void run()}><Play size={15} aria-hidden="true" /> Run tests</Button>}
        <Button onClick={submit} disabled={!!sending || waiting || !code.trim() || (submitted === code && !error && !graderFailed)}>
          <CloudUpload size={16} aria-hidden="true" /> {submitted === undefined ? 'Submit solution' : 'Submit revision'}
        </Button>
      </div>
    </div>
    {error && <p className="assessment-notice" role="alert">{submissionErrorMessage(error)}</p>}
    <div className="work-grid assessment-grid">
      <section className="panel instructions" aria-labelledby="assessment-problem-title">
        <div className="panel-bar"><h2><FileText size={16} aria-hidden="true" /> Problem</h2></div>
        <div className="reading">
          <h2 id="assessment-problem-title">{problem.title}</h2>
          <div className="my-4 flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground">
            <Difficulty level={problem.difficulty} /> {problem.topic}
          </div>
          <ProblemDescription problem={problem} />
        </div>
      </section>
      <section className="panel editor" aria-label="Code">
        <div className="panel-bar"><h2><CodeXml size={16} aria-hidden="true" /> C++20</h2></div>
        <div className="editor-body"><CodeEditor code={code} changeCode={edit} busy={!!status} /></div>
      </section>
      <TestCases cases={problem.cases} status={status} outputs={current?.outputs} error={current?.error}
        selected={selected} select={select} />
    </div>
  </>
}

function AssessmentReview({ problems, attempt, retry, sending, pollErrors, sendError, restart }: {
  problems: AssessmentProblem[]
  attempt: AssessmentAttempt
  retry: (id: string) => void
  sending?: AssessmentSlug
  pollErrors: Record<string, number>
  sendError?: SendError
  restart: () => void
}) {
  const accepted = problems.filter(({ slug }) => attempt.answers[slug]?.submission?.view.status === 'ACCEPTED').length
  return <section className="assessment-review" aria-labelledby="assessment-review-title">
    <div className="assessment-review-header">
      <div>
        <h1 id="assessment-review-title">Assessment review</h1>
        <p>{attempt.finishedAt !== undefined ? 'Round finished' : 'Time expired'} · {accepted} / {problems.length} solved</p>
      </div>
      <Button variant="outline" onClick={restart} disabled={!!sending}>Start new round</Button>
    </div>
    <div className="assessment-results">
      {problems.map(problem => {
        const answer = attempt.answers[problem.slug]
        const submission = answer?.submission
        const error = submission && pollErrors[submission.view.id]
        return <article className="assessment-card assessment-result cases" key={problem.slug}>
          <div className="assessment-result-heading">
            <h2>{problem.title}</h2>
            <Difficulty level={problem.difficulty} />
          </div>
          {sending === problem.slug && <p role="status">Sending the last submission…</p>}
          {sendError?.slug === problem.slug && <p role="alert">{submissionErrorMessage(sendError.status)}</p>}
          {submission ? <>
            <SubmissionPanel code={submission.source}
              attempt={error ? { source: submission.source, error, retryId: submission.view.id } : submission}
              retry={() => retry(submission.view.id)} />
            <details><summary>Submitted code</summary><pre><code>{submission.source}</code></pre></details>
          </> : sending !== problem.slug && <p>No solution submitted.</p>}
          {answer?.draft !== undefined && answer.draft !== submission?.source &&
            <details><summary>Unsubmitted draft</summary><pre><code>{answer.draft}</code></pre></details>}
          <Link className="path-related" href={'/problems/' + problem.slug}>
            Review in practice editor <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </article>
      })}
    </div>
  </section>
}
