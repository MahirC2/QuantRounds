'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { ChevronLeft, ChevronRight, CodeXml, List, Maximize2, Minimize2, Play, RotateCcw, Square } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import type { Problem, ProblemSummary } from '@/lib/problems'
import { filterProblems, filterQuery, readFilters, topicsOf } from '@/lib/problem-filter'
import { createRunner } from '@/lib/runner'
import { useLocalValue, useProblemFlags, useProgress } from '@/lib/storage'
import { Brand } from './brand'
import { AccountMenu } from './account-menu'
import { Instructions } from './instructions'
import { TestCases } from './test-cases'
import { Button } from './ui/button'

const CodeEditor = dynamic(() => import('./code-editor'), { ssr: false })

function ProblemNav({ catalog, slug }: { catalog: ProblemSummary[]; slug: string }) {
  const params = useSearchParams()
  const filters = readFilters(params, topicsOf(catalog))
  const query = filterQuery(filters)
  const progress = useProgress(catalog)
  // Keep the current problem in the sequence if solving or unsaving it
  // causes it to disappear from the filtered bank.
  const problems = filterProblems(catalog, filters, progress, slug)
  const index = problems.findIndex(item => item.slug === slug)
  const previous = problems[(index + problems.length - 1) % problems.length]
  const next = problems[(index + 1) % problems.length]
  return <nav aria-label="Problem navigation" className="flex items-center gap-0.5 text-sm text-muted-foreground">
    <Button asChild variant="ghost" size="sm">
      <Link href={'/problems' + query} aria-label="Browse problems"><List size={17} /><span>Problems</span></Link>
    </Button>
    {problems.length > 1 && <Button asChild variant="ghost" size="icon">
      <Link href={'/problems/' + previous.slug + query} aria-label="Previous problem" title={previous.title}><ChevronLeft size={17}/></Link>
    </Button>}
    <span className="font-mono text-xs">{index + 1} / {problems.length}</span>
    {problems.length > 1 && <Button asChild variant="ghost" size="icon">
      <Link href={'/problems/' + next.slug + query} aria-label="Next problem" title={next.title}><ChevronRight size={17}/></Link>
    </Button>}
  </nav>
}

type Result = { source: string; outputs?: string[]; error?: string }

export function Workspace({ problem, problems }: { problem: Problem; problems: ProblemSummary[] }) {
  const [code, saveCode] = useLocalValue('draft:' + problem.slug, problem.starter)
  const [, setLast] = useLocalValue('last', '')
  const { markSolved } = useProblemFlags(problem.slug)
  const [expanded, setExpanded] = useState(false)
  const [runner] = useState(createRunner)
  const [status, setStatus] = useState('')
  const [selected, select] = useState(0)
  const [result, setResult] = useState<Result>()
  const [replacement, setReplacement] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const busy = Boolean(status)
  const current = result?.source === code ? result : undefined

  useEffect(() => {
    setLast(problem.slug)
    return () => runner.dispose()
  }, [runner, problem.slug, setLast])

  function replace(next: string) {
    if (code === next) return
    if (code === problem.starter || code === problem.reference || !code.trim()) {
      saveCode(next)
      return
    }
    setReplacement(next)
    dialog.current?.showModal()
  }

  async function run() {
    setResult(undefined)
    if (window.matchMedia('(max-width: 760px)').matches) {
      document.getElementById('test-cases')?.scrollIntoView({ block: 'start' })
    }
    try {
      const outputs = await runner.run(code, problem.cases, setStatus)
      const failure = problem.cases.findIndex((test, i) => outputs[i] !== test.expected)
      select(Math.max(failure, 0))
      setResult({ source: code, outputs })
      if (failure < 0) markSolved()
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
          : <Button onClick={run} disabled={!code.trim()}><Play fill="currentColor" size={14} /> Run tests</Button>}
      </div>
    </header>
    <main className="work-grid">
      <Instructions problem={problem} busy={busy} onLoad={() => replace(problem.reference)} />
      <section className="panel editor" aria-label="Code">
        <div className="panel-bar">
          <h2><CodeXml size={17} /> Code</h2>
          <span className="ml-auto font-mono text-xs text-muted-foreground">C++20</span>
          <Button size="icon" variant="ghost" disabled={busy || code === problem.starter} title="Reset starter code" aria-label="Reset starter code" onClick={() => replace(problem.starter)}>
            <RotateCcw size={15}/>
          </Button>
          <Button size="icon" variant="ghost" className="expand-editor" title={expanded ? 'Show description' : 'Expand editor'}
            aria-label={expanded ? 'Show description' : 'Expand editor'} onClick={() => setExpanded(!expanded)}>
            {expanded ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}
          </Button>
        </div>
        <div className="editor-body"><CodeEditor code={code} changeCode={saveCode} busy={busy}/></div>
      </section>
      <TestCases cases={problem.cases} status={status} outputs={current?.outputs} error={current?.error}
        selected={selected} select={select} />
    </main>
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
