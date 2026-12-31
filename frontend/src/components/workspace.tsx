'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { BookOpen, ChevronLeft, ChevronRight, CloudUpload, CodeXml, List, LoaderCircle, Maximize2, Minimize2, Play, RotateCcw, Square } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import type { Problem, ProblemSummary } from '@/lib/problems'
import { hrtPrepHref, hrtPrepId, hrtPrepSections } from '@/lib/hrt-prep'
import { developmentRoadmap, roadmapSequence } from '@/lib/learner-roadmap'
import { pathHref, pathId, pathModules, pathProblemHref } from '@/lib/learning-path'
import { marketDataRecoveryExercises, marketDataRecoveryId, marketDataRecoveryPlaylist } from '@/lib/practice-playlists'
import { filterProblems, filterQuery, readFilters, topicsOf } from '@/lib/problem-filter'
import { roadmapQuestionQuery, roadmapStage, roadmapTrack, roadmapView, roadmapViewHref } from '@/lib/roadmap-navigation'
import { createRunner } from '@/lib/runner'
import { useAccountProgress, useDraft, useLocalValue, useProblemFlags, useProgress } from '@/lib/storage'
import { pending } from '@/lib/submissions'
import { DraftAlert, RestoreSubmission, saveLabels } from './draft-tools'
import { Brand } from './brand'
import { AccountMenu } from './account-menu'
import { Instructions } from './instructions'
import { TestCases } from './test-cases'
import { SubmissionPanel, useSubmission } from './submission'
import { Button } from './ui/button'

const CodeEditor = dynamic(() => import('./code-editor'), { ssr: false })

function ProblemNav({ catalog, slug }: { catalog: ProblemSummary[]; slug: string }) {
  const params = useSearchParams()
  const filters = readFilters(params, topicsOf(catalog))
  const view = roadmapView(params.get('view') ?? 'list')
  const fromRoadmap = params.get('from') === 'roadmap'
  const track = params.has('track') ? roadmapTrack(params.get('track')) : undefined
  const stage = roadmapStage(params.get('stage'))
  const query = filterQuery(filters)
  const progress = useProgress(catalog)
  const sequence = params.get('path')
  const firmPrep = sequence === hrtPrepId
  const modules = firmPrep ? hrtPrepSections(catalog) : sequence === pathId ? pathModules(catalog) : []
  const activeModule = modules.find(item => item.problems.some(problem => problem.slug === slug))
  const recovery = sequence === marketDataRecoveryId ? marketDataRecoveryExercises(catalog) : []
  const inRecovery = recovery.some(problem => problem.slug === slug)
  const ordered = fromRoadmap || inRecovery || !!activeModule
  // Keep the current problem in the sequence if solving or unsaving it
  // causes it to disappear from the filtered bank.
  const roadmap = fromRoadmap ? roadmapSequence(developmentRoadmap(catalog)) : undefined
  const problems = roadmap ?? (inRecovery ? recovery : activeModule ? modules.flatMap(item => item.problems)
    : filterProblems(catalog, filters, progress, slug))
  const index = problems.findIndex(item => item.slug === slug)
  const previous = ordered ? problems[index - 1] : problems[(index + problems.length - 1) % problems.length]
  const next = ordered ? problems[index + 1] : problems[(index + 1) % problems.length]
  const current = roadmap?.[index]
  function problemHref(slug: string) {
    const exercise = roadmap?.find(item => item.slug === slug)
    if (exercise) return exercise.href + roadmapQuestionQuery(view, 'development', exercise.stage, exercise.page)
    if (inRecovery) return recovery.find(problem => problem.slug === slug)?.href ?? '/problems/' + slug
    if (activeModule) return pathProblemHref(slug, firmPrep ? hrtPrepId : pathId)
    return '/problems/' + slug + query
  }
  return <nav aria-label="Problem navigation" className="flex items-center gap-0.5 text-sm text-muted-foreground">
    <Button asChild variant="ghost" size="sm">
      {fromRoadmap ? <Link href={roadmapViewHref(view, current ? 'development' : track, current?.stage ?? stage, current?.page)}
        aria-label="Back to roadmap"><List size={17} /><span>Roadmap</span></Link>
        : inRecovery ? <Link href={marketDataRecoveryPlaylist.href} aria-label="Back to Market Data Recovery playlist">
        <BookOpen size={17} /><span>Playlist</span>
      </Link> : activeModule ? <Link href={(firmPrep ? hrtPrepHref : pathHref) + '#' + activeModule.id}
        aria-label={firmPrep ? 'Back to HRT prep' : 'Back to the learning path'}>
        <BookOpen size={17} /><span>{firmPrep ? 'HRT prep' : 'Path'}</span>
      </Link>
        : <Link href={'/problems' + query} aria-label="Browse problems"><List size={17} /><span>Problems</span></Link>}
    </Button>
    {problems.length > 1 && previous && <Button asChild variant="ghost" size="icon">
      <Link href={problemHref(previous.slug)} aria-label="Previous problem" title={previous.title}><ChevronLeft size={17}/></Link>
    </Button>}
    <span className="font-mono text-xs">{index + 1} / {problems.length}</span>
    {problems.length > 1 && next && <Button asChild variant="ghost" size="icon">
      <Link href={problemHref(next.slug)} aria-label="Next problem" title={next.title}><ChevronRight size={17}/></Link>
    </Button>}
  </nav>
}

type Result = { source: string; outputs?: string[]; error?: string }

type WorkspaceProps = { problem: Problem; problems: ProblemSummary[] }

export function Workspace(props: WorkspaceProps) {
  const { user, ready, error, refresh } = useAccountProgress()
  if (!ready || (user && error)) return <main className="wrap py-8">
    <Brand />
    {!ready ? <p role="status" className="mt-12 text-sm text-muted-foreground">Loading your draft…</p> :
      <div role="alert" className="mt-12 space-y-4">
        <h1 className="text-xl font-semibold">Couldn’t load your saved draft</h1>
        <Button onClick={() => void refresh()}>Try again</Button>
        <AccountMenu />
      </div>}
  </main>
  const owner = user?.id ?? 'guest'
  return <EditorSession key={owner + ':' + props.problem.slug} {...props} owner={owner}/>
}

function EditorSession({ problem, problems, owner }: WorkspaceProps & { owner: string }) {
  const draft = useDraft(problem.slug, problem.starter)
  const { code, saveCode } = draft
  const [, setLast] = useLocalValue('last', '')
  const { markPracticed, markAttempted, markAccepted } = useProblemFlags(problem.slug)
  const [expanded, setExpanded] = useState(false)
  const [runner] = useState(createRunner)
  const [status, setStatus] = useState('')
  const [selected, select] = useState(0)
  const [result, setResult] = useState<Result>()
  const [panel, setPanel] = useState<'tests' | 'submission'>()
  const submission = useSubmission(problem.slug, owner)
  const recorded = useRef<string | null>(null)
  const params = useSearchParams()
  const restoreId = params.get('submission')
  const showSubmission = panel ? panel === 'submission' : !!submission.attempt
  const [replacement, setReplacement] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const busy = Boolean(status)
  const current = result?.source === code ? result : undefined

  useEffect(() => {
    setLast(problem.slug)
    return () => runner.dispose()
  }, [runner, problem.slug, setLast])

  useEffect(() => {
    const view = submission.attempt?.view
    if (!view || pending(view) || view.id === recorded.current || view.status === 'GRADER_ERROR') return
    recorded.current = view.id
    if (view.status === 'ACCEPTED') markAccepted(view.finishedAt)
    else markAttempted()
  }, [submission.attempt, markAccepted, markAttempted])

  function replace(next: string) {
    if (code === next) return
    if (code === problem.starter || code === problem.reference || !code.trim()) {
      saveCode(next)
      return
    }
    setReplacement(next)
    dialog.current?.showModal()
  }

  function openResults(panel: 'tests' | 'submission') {
    setPanel(panel)
    if (window.matchMedia('(max-width: 760px)').matches) {
      document.getElementById('test-cases')?.scrollIntoView({ block: 'start' })
    }
  }

  function submit() {
    openResults('submission')
    void submission.submit(code)
  }

  async function run() {
    openResults('tests')
    setResult(undefined)
    try {
      const outputs = await runner.run(code, problem.cases, setStatus)
      const failure = problem.cases.findIndex((test, i) => outputs[i] !== test.expected)
      select(Math.max(failure, 0))
      setResult({ source: code, outputs })
      if (failure < 0) markPracticed()
    } catch (error) {
      setResult({ source: code, error: error instanceof Error ? error.message : 'Unable to run tests.' })
    } finally {
      setStatus('')
    }
  }

  return <div className="workspace" data-focus={expanded}>
    <header className="workspace-header">
      <Brand />
      <ProblemNav catalog={problems} slug={problem.slug} />
      <div className="workspace-actions">
        <AccountMenu compact />
        {busy ? <Button variant="outline" onClick={() => runner.dispose()}><Square size={14} /> Stop</Button>
          : <Button variant="outline" onClick={run} title="Run public cases in this browser" disabled={!code.trim()}>
            <Play fill="currentColor" size={14} /> Run tests
          </Button>}
        <Button onClick={submit} disabled={submission.busy || !code.trim()} aria-describedby="submission-help"
          title="Send this draft to the grader for public and hidden tests">
          {submission.busy ? <LoaderCircle className="animate-spin" size={16}/> : <CloudUpload size={16}/>} Submit
        </Button>
        <span className="sr-only" id="submission-help">Send this draft to the grader for public and hidden tests.</span>
      </div>
    </header>
    <main className="work-grid">
      <Instructions problem={problem} busy={busy} recoveryPlaylist={params.get('path') === marketDataRecoveryId}
        onLoad={() => replace(problem.reference)} />
      <section className="panel editor" aria-label="Code">
        <div className="panel-bar">
          <h2><CodeXml size={17} /> Code</h2>
          <span className="ml-auto text-xs text-muted-foreground">{saveLabels[draft.status]}</span>
          <span className="hidden font-mono text-xs text-muted-foreground min-[450px]:inline">C++20</span>
          <Button size="icon" variant="ghost" disabled={busy || code === problem.starter} title="Reset starter code" aria-label="Reset starter code" onClick={() => replace(problem.starter)}>
            <RotateCcw size={15}/>
          </Button>
          <Button size="icon" variant="ghost" className="expand-editor" title={expanded ? 'Show description' : 'Expand editor'}
            aria-label={expanded ? 'Show description' : 'Expand editor'} onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}
          </Button>
        </div>
        <DraftAlert draft={draft} />
        <div className="editor-body"><CodeEditor code={code} changeCode={saveCode} busy={busy}/></div>
      </section>
      <TestCases cases={problem.cases} status={status} outputs={current?.outputs} error={current?.error}
        selected={selected} select={select} submission={{ visible: showSubmission, select: setPanel,
          content: <SubmissionPanel attempt={submission.attempt} bestBenchmark={submission.bestBenchmark} code={code} retry={submission.retry}/> }} />
    </main>
    {restoreId && <RestoreSubmission key={restoreId} id={restoreId} signedIn={owner !== 'guest'} slug={problem.slug} saveCode={saveCode} />}
    <dialog ref={dialog} aria-labelledby="replace-heading" className="m-auto w-[min(90%,390px)] rounded-xl border border-border bg-[#13191e] p-6 text-white backdrop:bg-black/70">
      <h2 id="replace-heading" className="text-xl">Replace your draft?</h2>
      <p className="mt-3 mb-6 text-sm text-muted-foreground">This will replace your edits with the {replacement === problem.reference ? 'reference solution' : 'original starter code'}.</p>
      <form method="dialog" className="flex justify-end gap-2">
        <Button variant="outline">Cancel</Button>
        <Button onClick={() => saveCode(replacement)}>Replace draft</Button>
      </form>
    </dialog>
  </div>
}
