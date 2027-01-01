import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, CloudUpload, LoaderCircle, RefreshCw } from 'lucide-react'
import { enqueue, pollSubmission, SubmissionFailure } from '@/lib/submit-client'
import { bestPairedLatency, orderBookPerformanceSlug, pairedLatency, type PairedLatency } from '@/lib/performance-lab'
import { useLocalValue } from '@/lib/storage'
import { pending, submissionId, type Submission } from '@/lib/submissions'
import { ExecutionMetrics } from './execution-metrics'
import { PerformanceComparison } from './performance-comparison'
import { Button } from './ui/button'

type Attempt = {
  source?: string
  view?: Submission
  error?: number
  retryId?: string
}

// Keep only a pending identifier in tab storage. After a reload we can show
// the earlier verdict but cannot claim it belongs to the current editor text.
export function useSubmission(slug: string, owner: string) {
  const [attempt, setAttempt] = useState<Attempt>()
  const [savedBenchmark, saveBenchmark] = useLocalValue('performance-lab:order-book-v1:best-p99', '')
  const benchmark = attempt?.view?.benchmark

  useEffect(() => {
    if (!benchmark) return
    const latency = pairedLatency(benchmark)
    if (latency.baselineNs > 0) saveBenchmark(previous => JSON.stringify(bestPairedLatency(previous, latency)))
  }, [benchmark, saveBenchmark])

  const active = useRef<AbortController | null>(null)
  const key = 'quantrounds:v1:pending:' + (owner === 'guest' ? '' : owner + ':') + slug

  const track = useCallback(async (source: string | undefined, resumeId?: string) => {
    if (active.current) return
    const task = new AbortController()
    active.current = task
    const signal = task.signal
    let id = resumeId
    function remember(id?: string) {
      try {
        if (id) sessionStorage.setItem(key, id)
        else sessionStorage.removeItem(key)
      } catch { /* Tracking still works when storage is unavailable. */ }
    }

    try {
      setAttempt({ source })
      if (!id) {
        if (source === undefined) return
        const view = await enqueue(slug, source, signal, owner)
        if (signal.aborted) return
        setAttempt({ source, view })
        if (!pending(view)) return
        id = view.id
        remember(id)
      }
      await pollSubmission(slug, id, signal, view => setAttempt({ source, view }))
      if (!signal.aborted) remember()
    } catch (failure) {
      if (signal.aborted) return
      const error = failure instanceof SubmissionFailure ? failure.status : 503
      const retryId = error === 404 || error === 401 || error === 403 ? undefined : id
      if (!retryId) remember()
      setAttempt({ source, error, retryId })
    } finally {
      if (active.current === task) active.current = null
    }
  }, [slug, key, owner])

  useEffect(() => {
    let mounted = true
    queueMicrotask(() => {
      if (!mounted) return
      try {
        const id = sessionStorage.getItem(key)
        if (id && submissionId.test(id)) void track(undefined, id)
      } catch { /* No saved task to resume. */ }
    })
    return () => {
      mounted = false
      active.current?.abort()
      active.current = null
    }
  }, [key, track])

  return {
    attempt,
    bestBenchmark: benchmark && bestPairedLatency(savedBenchmark, pairedLatency(benchmark)),
    busy: !!attempt && !attempt.error && (!attempt.view || pending(attempt.view)),
    submit: (source: string) => track(source),
    retry: () => attempt?.retryId && track(attempt.source, attempt.retryId),
  }
}

const verdicts: Record<Submission['status'], [string, string]> = {
  QUEUED: ['Queued', 'Waiting for a grader. You can keep editing while you wait.'],
  RUNNING: ['Grading', 'Compiling your submission and checking public and hidden cases.'],
  ACCEPTED: ['Accepted', 'Your solution passed every public and hidden case.'],
  WRONG_ANSWER: ['Wrong answer', 'Run tests to compare the public outputs. Check edge cases and reset any global state between calls.'],
  COMPILATION_ERROR: ['Compilation error', 'Run tests to see compiler diagnostics for the public cases. Check the required function signature.'],
  RUNTIME_ERROR: ['Runtime error', 'Check array bounds, division by zero and memory use. Run tests to investigate the public cases.'],
  TIME_LIMIT_EXCEEDED: ['Time limit exceeded', 'Check for infinite loops and review how your algorithm scales with input size.'],
  GRADER_ERROR: ['Grader unavailable', 'The grader couldn’t complete this submission. Try submitting again later.'],
}

const problems: Record<number, string> = {
  400: 'Check your code and the required function signature before submitting.',
  402: 'This challenge requires an active Pro subscription.',
  401: 'Sign in to submit a solution on this server. You can still run public tests as a guest.',
  403: 'Your session changed. Refresh this page before submitting again.',
  404: 'The challenge or submission is unavailable in this session.',
  408: 'Grading is taking longer than expected. Check the status without sending your code again.',
  413: 'Reduce your code to 32 KiB or less and try again.',
  429: 'The queue is busy. Wait a moment before trying again.',
  503: 'The server couldn’t confirm your submission. You can still run public tests in this browser.',
}

export function submissionErrorMessage(status: number) {
  return problems[status] ?? problems[503]
}

export function SubmissionPanel({ attempt, bestBenchmark, code, retry }: {
  attempt?: Attempt; bestBenchmark?: PairedLatency; code: string; retry: () => void
}) {
  if (!attempt) return <div className="case-body verdict">
    <h3><CloudUpload size={20} /> Server grading</h3>
    <p>Submit sends your C++ code to the grader for public and hidden tests. Run tests checks the public cases in your browser.</p>
  </div>

  const { source, view, error, retryId } = attempt
  const waiting = !error && (!view || pending(view))
  const success = view?.status === 'ACCEPTED'
  const performance = view?.slug === orderBookPerformanceSlug
  const [title, message] = error
    ? [retryId ? 'Status unavailable' : 'Submission unavailable', submissionErrorMessage(error)]
    : view ? verdicts[view.status] : [source === undefined ? 'Checking status' : 'Submitting', 'Connecting to the grader…']
  return <div className="case-body verdict" role="status" aria-atomic="true">
    <h3 className={waiting ? '' : success ? 'success' : 'failure'}>
      {waiting ? <LoaderCircle size={19} className="animate-spin text-primary" />
        : success ? <CircleCheck size={20}/> : <CircleAlert size={20}/>}
      {title}
      {view && !waiting && view.status !== 'GRADER_ERROR' && <span>{view.passed} / {view.total} passed</span>}
    </h3>
    {source !== code && <p className="verdict-note">
      {source === undefined ? 'Restored submission. Your draft may have changed.' : 'This submission is for an earlier draft.'}
    </p>}
    <p>{view?.benchmark ? 'Your solution passed the public, hidden, and benchmark workload checks.' : message}</p>
    {performance && success && !view?.benchmark && <p>Use the native Judge0 setup to collect order-book benchmark results.</p>}
    {performance && view?.status === 'WRONG_ANSWER' && view.total === 13 && view.passed === 12 &&
      <p>The routine cases passed. Check how your book handles replacements and removals on the full benchmark workload.</p>}
    {view && <ExecutionMetrics view={view.benchmark ? { ...view, memoryKiB: undefined } : view} />}
    {view?.benchmark && <PerformanceComparison benchmark={view.benchmark} passed={view.passed} total={view.total}
      memoryKiB={view.memoryKiB} best={bestBenchmark} />}
    {retryId && <Button size="sm" variant="outline" className="mt-3" onClick={retry}>
      <RefreshCw size={14}/> Check status
    </Button>}
  </div>
}
