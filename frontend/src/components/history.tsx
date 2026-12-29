'use client'

import Link from 'next/link'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck,
  CircleX, Clock3, CodeXml, Copy, History as HistoryIcon, LoaderCircle, RefreshCw, X } from 'lucide-react'
import { fetchHistoryDetail, fetchHistoryPage, hasNewVerdict, HistoryError, type HistoryItem } from '@/lib/history'
import type { ProblemSummary } from '@/lib/problems'
import { hasMetrics, pending, type Submission } from '@/lib/submissions'
import { ExecutionMetrics } from './execution-metrics'
import { Button } from './ui/button'
import './history.css'

const verdicts = {
  QUEUED: ['Queued', Clock3, 'pending'],
  RUNNING: ['Grading', LoaderCircle, 'pending'],
  ACCEPTED: ['Accepted', CircleCheck, 'success'],
  WRONG_ANSWER: ['Wrong answer', CircleX, 'error'],
  COMPILATION_ERROR: ['Compilation error', CircleAlert, 'error'],
  RUNTIME_ERROR: ['Runtime error', CircleAlert, 'error'],
  TIME_LIMIT_EXCEEDED: ['Time limit exceeded', Clock3, 'error'],
  GRADER_ERROR: ['Grader unavailable', CircleAlert, 'pending'],
} as const satisfies Record<Submission['status'], readonly [string, typeof Clock3, string]>

const timestamps = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function Verdict({ status }: { status: Submission['status'] }) {
  const [label, Icon, tone] = verdicts[status]
  return <span className="history-verdict" data-tone={tone}>
    <Icon size={15} aria-hidden="true" className={status === 'RUNNING' ? 'animate-spin' : ''}/>{label}
  </span>
}

type HistoryProps = {
  problems: ProblemSummary[]
  onSessionExpired?: () => void
  onRefreshProgress?: () => void
}

// Each request is keyed to the current page or selected submission. Abort on
// navigation and never retain a previous account's data on a failed refresh.
function useHistoryRequest<T>(
  load: (signal: AbortSignal) => Promise<T>,
  onSessionExpired?: () => void,
  refreshWhile?: (value: T, previous?: T) => boolean,
) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({})
  const [attempt, setAttempt] = useState(0)
  const request = useEffectEvent(load)
  const expired = useEffectEvent(() => onSessionExpired?.())
  const refresh = useEffectEvent((value: T, previous?: T) => refreshWhile?.(value, previous))

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout>
    let previous: T | undefined
    async function read() {
      try {
        const data = await request(signal)
        if (signal.aborted) return
        setResult({ data })
        if (refresh(data, previous)) timer = setTimeout(read, 5000)
        previous = data
      } catch (err) {
        if (signal.aborted) return
        const status = err instanceof HistoryError ? err.status : 0
        if (status === 401 || status === 403) {
          setResult({ error: 'Sign in again to see your submissions.' })
          expired()
        } else {
          setResult({ error: status === 404 ? 'This submission is unavailable.' : 'Couldn’t load your submissions.' })
        }
      }
    }
    void read()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [attempt])

  return { ...result, retry: () => { setResult({}); setAttempt(n => n + 1) } }
}

function RequestState({ error, retry }: { error?: string; retry: () => void }) {
  return <div className="history-notice" role="status">
    {error ? <>{error}<Button size="sm" variant="outline" onClick={retry}>Try again</Button></>
      : <><LoaderCircle size={19} className="animate-spin text-primary"/> Loading submission history…</>}
  </div>
}

function SavedCode({ item, problem, onSessionExpired }: {
  item: HistoryItem; problem?: ProblemSummary; onSessionExpired?: () => void
}) {
  const { data, ...state } = useHistoryRequest(signal => fetchHistoryDetail(item.id, signal), onSessionExpired)
  const [copied, setCopied] = useState<'ok' | 'failed'>()
  if (!data) return <RequestState {...state} />
  const source = data.source
  if (!source || data.slug !== item.slug) return <p className="history-notice">This submission has no saved code.</p>
  const latest = pending(data) && item.status !== 'QUEUED' ? item : data
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('ok')
    } catch {
      setCopied('failed')
    }
  }
  return <>
    <div className="history-code-meta">
      <Verdict status={latest.status} />
      <time dateTime={data.createdAt}>{timestamps.format(new Date(data.createdAt))}</time>
    </div>
    <ExecutionMetrics view={latest} />
    <pre tabIndex={0} aria-label="Submitted C++20 source"><code>{source}</code></pre>
    {copied === 'failed' && <p className="history-copy-error" role="alert">Select the code above to copy it manually.</p>}
    <div className="history-code-actions">
      <Button variant="outline" onClick={() => copy(source)} aria-live="polite">
        {copied === 'ok' ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy code</>}
      </Button>
      {problem && <Button asChild>
        <Link prefetch={false} href={'/problems/' + item.slug + '?submission=' + item.id}>
          Open in editor <ArrowUpRight size={16}/>
        </Link>
      </Button>}
    </div>
  </>
}

function HistoryRows({ problems, slug, before, page, onPage, onSessionExpired, onRefreshProgress }: HistoryProps & {
  slug: string; before: string | null; page: number; onPage: (next: string | null) => void
}) {
  const { data, ...state } = useHistoryRequest(
    signal => fetchHistoryPage(slug, before, signal), onSessionExpired, (result, previous) => {
      if (hasNewVerdict(previous, result)) onRefreshProgress?.()
      return result.items.some(pending)
    },
  )
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<HistoryItem>()
  const find = (slug: string) => problems.find(problem => problem.slug === slug)

  if (!data) return <RequestState {...state}/>
  if (!data.items.length) return <div className="history-notice">
    <HistoryIcon size={23} className="text-primary" />
    <p>{slug ? 'No submissions for this problem yet.' : 'Submit a solution to see your grading results here.'}</p>
    <Button variant="outline" size="sm" asChild>
      <Link href={slug ? '/problems/' + slug : '/problems'}>{slug ? 'Open problem' : 'Browse problems'} <ChevronRight size={15}/></Link>
    </Button>
  </div>
  const measured = data.items.some(hasMetrics)
  return <>
    <table className="history-table" aria-label="Submissions, newest first">
      <thead><tr>
        <th scope="col">Problem</th><th scope="col">Verdict</th><th scope="col">Passed</th>
        {measured && <th scope="col">Execution</th>}
        <th scope="col">Submitted</th><th scope="col"><span className="sr-only">Saved code</span></th>
      </tr></thead>
      <tbody>
        {data.items.map(item => {
          const problem = find(item.slug)
          const date = timestamps.format(new Date(item.createdAt))
          return <tr key={item.id}>
            <td>{problem
              ? <Link prefetch={false} href={'/problems/' + item.slug}>{problem.title}</Link>
              : <span>{item.slug}</span>}</td>
            <td><Verdict status={item.status} /></td>
            <td>{pending(item) || item.status === 'GRADER_ERROR' ? '—' : <>
              {item.passed} / {item.total}<span className="sr-only"> cases passed</span>
            </>}</td>
            {measured && <td className="history-metrics">
              {hasMetrics(item) ? <ExecutionMetrics view={item} compact/> : <span className="history-unmeasured">—</span>}
            </td>}
            <td><time dateTime={item.createdAt}>{date}</time></td>
            <td>{item.hasSource ? <Button size="sm" variant="ghost" aria-haspopup="dialog"
              aria-label={'View code for ' + (problem?.title ?? item.slug) + ', ' + date}
              onClick={() => { setSelected(item); dialog.current?.showModal() }}>
              <CodeXml size={16}/> View code
            </Button> : <span title="This submission predates saved code">No code</span>}</td>
          </tr>
        })}
      </tbody>
    </table>
    {(page > 1 || data.nextCursor) && <nav className="history-pages" aria-label="Submission history pages">
      <Button size="sm" variant="ghost" disabled={page === 1} onClick={() => onPage(null)}>
        <ChevronLeft size={14}/> Newer
      </Button>
      <span>Page {page}</span>
      <Button size="sm" variant="ghost" disabled={!data.nextCursor} onClick={() => onPage(data.nextCursor)}>
        Older <ChevronRight size={14}/>
      </Button>
    </nav>}
    <dialog ref={dialog} className="history-dialog" aria-labelledby="history-code-title" onClose={() => setSelected(undefined)}>
      <div className="history-code-title">
        <h3 id="history-code-title">{selected ? find(selected.slug)?.title ?? selected.slug : 'Submitted code'}</h3>
        <Button size="icon" variant="ghost" aria-label="Close saved code" onClick={() => dialog.current?.close()}><X size={18}/></Button>
      </div>
      {selected && <SavedCode key={selected.id} item={data.items.find(item => item.id === selected.id) ?? selected}
        problem={find(selected.slug)} onSessionExpired={onSessionExpired}/>}
    </dialog>
  </>
}

export function History({ problems, onSessionExpired, onRefreshProgress }: HistoryProps) {
  const [slug, setSlug] = useState('')
  const [cursors, setCursors] = useState<string[]>([])
  const [version, setVersion] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const before = cursors.at(-1) ?? null

  function changePage(next: string | null) {
    setCursors(list => next ? [...list, next] : list.slice(0, -1))
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }

  return <section id="history" aria-labelledby="history-title">
    <div className="history-toolbar">
      <h2 id="history-title" ref={heading} tabIndex={-1}>Submission history</h2>
      <label>
        <select aria-label="Filter submission history by problem" value={slug}
          onChange={event => { setSlug(event.target.value); setCursors([]) }}>
          <option value="">All problems</option>
          {problems.map(problem => <option key={problem.slug} value={problem.slug}>{problem.title}</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={15}/>
      </label>
      <Button variant="outline" size="icon" aria-label="Refresh submission history" title="Show latest submissions"
        onClick={() => { setCursors([]); setVersion(v => v + 1); onRefreshProgress?.() }}><RefreshCw size={15}/></Button>
    </div>
    <div className="history-list">
      <HistoryRows key={[slug, before, version].join(':')} problems={problems} slug={slug} before={before}
        page={cursors.length + 1} onPage={changePage} onSessionExpired={onSessionExpired} onRefreshProgress={onRefreshProgress}/>
    </div>
  </section>
}
