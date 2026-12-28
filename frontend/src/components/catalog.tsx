'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Activity, ArrowRight, ArrowUpRight, Bookmark, ChartNoAxesColumn, CheckCircle2, CodeXml, Layers, Network, Radio, Repeat2, X } from 'lucide-react'
import { problems, type Problem } from '@/lib/problems'
import { useLocalValue, useProblemFlags } from '@/lib/storage'
import { Difficulty, SaveButton } from './problem-meta'
import { Button } from './ui/button'
import { Brand } from './brand'
import { AccountMenu } from './account-menu'

const illustrations = {
  'market-data-gap': [Radio, 'mint'],
  'tightest-spread': [Activity, 'blue'],
  'latency-percentile': [ChartNoAxesColumn, 'purple'],
  'ring-buffer-overruns': [Repeat2, 'amber'],
  'sweep-the-book': [Layers, 'pink'],
} as const

type Filter = 'All' | Problem['difficulty'] | 'Saved'

function ProblemCard({ problem, savedOnly }: { problem: Problem; savedOnly: boolean }) {
  const flags = useProblemFlags(problem.slug)
  if (savedOnly && !flags.saved) return null
  const [Icon, color] = illustrations[problem.slug as keyof typeof illustrations] ?? [Network, 'mint']

  return <article className="problem-card group">
    <div className="flex items-center gap-3">
      <span className="topic-icon" data-color={color}><Icon size={23} strokeWidth={1.8} /></span>
      <Difficulty level={problem.difficulty} />
      <div className="ml-auto -mr-2"><SaveButton title={problem.title} {...flags} /></div>
    </div>
    <h3 className="mt-5 text-[21px] font-semibold tracking-[-.035em]">
      <Link className="after:absolute after:inset-0 after:rounded-xl" href={'/problems/' + problem.slug}>{problem.title}</Link>
    </h3>
    <p className="mt-2 flex-1 text-[14.5px] leading-[1.57] text-muted-foreground">{problem.summary}</p>
    <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
      <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
        {flags.solved ? <span className="flex items-center gap-1.5 text-primary"><CheckCircle2 size={15} /> Solved</span> : problem.topic}
        <span className="size-[3px] rounded-full bg-[#475058]" /> {problem.cases.length} tests
      </span>
      <ArrowUpRight aria-hidden="true" size={18} className="text-[#8e969f] transition-colors group-hover:text-primary" />
    </div>
  </article>
}

export function Catalog() {
  const [filter, setFilter] = useState<Filter>('All')
  return <section className="wrap section-pad" id="problems" aria-labelledby="catalog-heading">
    <div className="catalog-bar">
      <h2 id="catalog-heading">Practice problems</h2>
      <div className="filters" role="group" aria-label="Filter practice problems">
        {(['All', 'Easy', 'Medium', 'Hard', 'Saved'] as const).map((label) =>
          <button key={label} type="button" aria-pressed={filter === label} onClick={() => setFilter(label)}>
            {label === 'Saved' && <Bookmark size={14} />} {label}
          </button>
        )}
      </div>
    </div>
    <div className="catalog-grid">
      {problems.filter(p => filter === 'All' || filter === 'Saved' || p.difficulty === filter)
        .map(problem => <ProblemCard problem={problem} key={problem.slug} savedOnly={filter === 'Saved'} />)}
      {filter === 'Saved' && <div className="empty-saved col-span-full rounded-xl border border-dashed border-border p-10 text-center">
        <Bookmark size={22} className="mx-auto mb-3 text-primary" />
        <h3 className="text-lg font-medium">No saved problems yet</h3>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">Use the bookmark on a problem to keep it here in this browser.</p>
        <Button variant="outline" onClick={() => setFilter('All')}>Show all problems</Button>
      </div>}
    </div>
  </section>
}

export function Header() {
  const [expanded, setExpanded] = useState(false)
  const [last] = useLocalValue('last', '')
  const selected = problems.find(p => p.slug === last) || problems[0]
  return <header className="site-header">
    <div className="wrap relative flex h-full items-center justify-between">
      <Brand />
      <nav id="site-nav" aria-label="Main navigation" data-open={expanded}>
        <a href="#problems" onClick={() => setExpanded(false)}>Problems</a>
        <a href="#how-it-works" onClick={() => setExpanded(false)}>How it works</a>
        <a href="#faq" onClick={() => setExpanded(false)}>FAQ</a>
      </nav>
      <div className="header-actions">
        <AccountMenu />
        <Button asChild variant="outline" className="editor-link"><Link href={'/problems/' + selected.slug}>
          <CodeXml size={17} /> Open editor
        </Link></Button>
      </div>
      <button className="menu-toggle" aria-expanded={expanded} aria-controls="site-nav" aria-label={expanded ? 'Close menu' : 'Open menu'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X size={23} /> : <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="1.7"><path d="M2 7h18M2 15h18"/></svg>}
      </button>
    </div>
  </header>
}

export function StartButton() {
  const [last] = useLocalValue('last', '')
  const recent = problems.find(p => p.slug === last)
  return <Button asChild size="lg"><Link href={'/problems/' + (recent ?? problems[0]).slug}>
    {recent ? 'Continue coding' : 'Start coding'} <ArrowRight size={18} />
  </Link></Button>
}
