import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, BookOpen, CheckCircle2, ChevronDown, FileText, Lightbulb } from 'lucide-react'
import type { Problem } from '@/lib/problems'
import { debuggingIncidents, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneHref, marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { orderBookPerformanceSlug, performanceLabHref } from '@/lib/performance-lab'
import { recoveryPathHref } from '@/lib/practice-playlists'
import { useProblemFlags } from '@/lib/storage'
import { CompanyLabels } from './company-labels'
import { Difficulty, QuestionNumber, SaveButton } from './problem-meta'
import { Button } from './ui/button'
import { BenchmarkPlanNote } from './benchmark-plan-note'

type Props = { problem: Problem; onLoad: () => void; busy: boolean; recoveryPlaylist: boolean }

export function ProblemDescription({ problem }: { problem: Pick<Problem, 'description' | 'cases' | 'constraints'> }) {
  return <>
    {problem.description.map(text => <p key={text}>{text}</p>)}
    <h2>Example</h2>
    <pre><span>Input    </span>{problem.cases[0].input}{'\n'}<span>Output   </span>{problem.cases[0].expected}</pre>
    <h2>Constraints</h2>
    <ul>{problem.constraints.map(text => <li key={text}>{text}</li>)}</ul>
  </>
}

export function Instructions({ problem, onLoad, busy, recoveryPlaylist }: Props) {
  const [solution, setSolution] = useState(false)
  const flags = useProblemFlags(problem.slug)
  const incident = problem.slug === marketDataDebuggingSlug || problem.slug === marketDataRecoveryDebuggingSlug
    ? debuggingIncidents[problem.slug] : undefined
  return <section className="panel instructions" aria-label="Problem">
    <div className="panel-bar">
      <button aria-pressed={!solution} onClick={() => setSolution(false)}><FileText size={16} /> Description</button>
      <button aria-pressed={solution} onClick={() => setSolution(true)}><BookOpen size={16}/> Solution</button>
      <div className="ml-auto"><SaveButton title={problem.title} {...flags}/></div>
    </div>
    <div className="reading" key={String(solution)}>
      <h1>{problem.title}</h1>
      <div className="my-4 flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground">
        <QuestionNumber position={problem.position} />
        <Difficulty level={problem.difficulty} />
        <span>{problem.topic}</span>
        <CompanyLabels slug={problem.slug} linkToSource />
        {flags.solved && <span className="flex items-center gap-1.5 text-primary"><CheckCircle2 size={14} /> Solved</span>}
        {!flags.solved && (flags.attempted ? <span className="text-amber-300">Attempted</span>
          : flags.practiced && <span className="text-sky-300" title="Public tests passed. Submit to solve.">Practiced</span>)}
      </div>
      {problem.slug === marketDataCapstoneSlug && <Link href={recoveryPlaylist ? recoveryPathHref(marketDataCapstoneHref) : marketDataCapstoneHref}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        Open the feed replay <ArrowRight size={15} aria-hidden="true" />
      </Link>}
      {incident && <Link href={recoveryPlaylist ? recoveryPathHref(incident.href) : incident.href}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        Open the incident replay <ArrowRight size={15} aria-hidden="true" />
      </Link>}
      {problem.slug === orderBookPerformanceSlug && <Link href={performanceLabHref}
        className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
        Open the Performance Lab <ArrowRight size={15} aria-hidden="true" />
      </Link>}
      {problem.slug === orderBookPerformanceSlug && <BenchmarkPlanNote />}
      {solution ? <>
        <h2>Approach</h2>
        <p>{problem.explanation}</p>
        <h2>Reference solution</h2>
        <pre><code>{problem.reference}</code></pre>
        <Button variant="outline" disabled={busy} onClick={onLoad}>Load solution in editor</Button>
      </> : <>
        <ProblemDescription problem={problem} />
        <details>
          <summary><Lightbulb size={16}/> Hint <ChevronDown size={16} className="ml-auto"/></summary>
          <p>{problem.hint}</p>
        </details>
      </>}
    </div>
  </section>
}
