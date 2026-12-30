'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Activity, ArrowRight, ArrowUpRight, Bookmark, ChartNoAxesColumn, CheckCircle2, CodeXml, Layers, Network, Radio, Repeat2, X } from 'lucide-react'
import { learnHref } from '@/lib/learning-path'
import type { ProblemSummary } from '@/lib/problems'
import { filterQuery } from '@/lib/problem-filter'
import { useAccountProgress, useLocalValue, useProblemFlags, useProgress } from '@/lib/storage'
import { Difficulty, SaveButton } from './problem-meta'
import { Button } from './ui/button'
import { Brand } from './brand'
import { AccountMenu } from './account-menu'

const illustrations = {
  'Market Data': [Radio, 'mint'],
  'Trading Systems': [Activity, 'blue'],
  'Performance': [ChartNoAxesColumn, 'purple'],
  'Data Structures': [Repeat2, 'amber'],
  'Order Books': [Layers, 'pink'],
  'Networking': [Network, 'cyan'],
} as const

export function TopicIcon({ topic }: { topic: string }) {
  const [Icon, color] = Object.hasOwn(illustrations, topic)
    ? illustrations[topic as keyof typeof illustrations] : [Network, 'mint']
  return <span className="topic-icon" data-color={color} aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span>
}

type Filter = 'All' | ProblemSummary['difficulty'] | 'Saved'
type CatalogProps = { problems: ProblemSummary[] }

function ProblemCard({ problem, query }: { problem: ProblemSummary; query: string }) {
  const flags = useProblemFlags(problem.slug)

  return <article className="problem-card group">
    <div className="flex items-center gap-3">
      <TopicIcon topic={problem.topic} />
      <Difficulty level={problem.difficulty} />
      <div className="ml-auto -mr-2"><SaveButton title={problem.title} {...flags} /></div>
    </div>
    <h3 className="mt-5 text-[21px] font-semibold tracking-[-.035em]">
      <Link className="after:absolute after:inset-0 after:rounded-xl" href={'/problems/' + problem.slug + query}>{problem.title}</Link>
    </h3>
    <p className="mt-2 flex-1 text-[14.5px] leading-[1.57] text-muted-foreground">{problem.summary}</p>
    <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
      <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
        {flags.solved ? <span className="flex items-center gap-1.5 text-primary"><CheckCircle2 size={15} /> Solved</span> : problem.topic}
        <span className="size-[3px] rounded-full bg-[#475058]" /> {problem.caseCount} tests
      </span>
      <ArrowUpRight aria-hidden="true" size={18} className="text-[#8e969f] transition-colors group-hover:text-primary" />
    </div>
  </article>
}

export function Catalog({ problems }: CatalogProps) {
  const [filter, setFilter] = useState<Filter>('All')
  const { saved } = useProgress(problems)
  const matches = problems.filter(p => filter === 'Saved' ? saved.has(p.slug) : filter === 'All' || p.difficulty === filter)
  const query = filterQuery(filter === 'Saved' ? { saved: true } : filter === 'All' ? {} : { difficulty: filter })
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
      {matches.slice(0, 6).map(problem => <ProblemCard problem={problem} key={problem.slug} query={query} />)}
      {!matches.length && <div className="col-span-full rounded-xl border border-dashed border-border p-10 text-center">
        <Bookmark size={22} className="mx-auto mb-3 text-primary" />
        <h3 className="mb-3 text-lg font-medium">{filter === 'Saved' ? 'No saved problems yet' : 'No problems at this difficulty'}</h3>
        {filter === 'Saved' && <p className="mb-5 text-sm text-muted-foreground">Use the bookmark on a problem to keep it here.</p>}
        <Button variant="outline" onClick={() => setFilter('All')}>Show all problems</Button>
      </div>}
    </div>
    <div className="mt-7 flex justify-center">
      <Button asChild variant="outline" size="lg"><Link href={'/problems' + query}>
        {matches.length > 6 ? 'View all ' + matches.length + ' problems' : 'Open problem bank'} <ArrowRight size={16} />
      </Link></Button>
    </div>
  </section>
}

export function Header({ problems, bank = false, dashboard = false, learn = false }:
  CatalogProps & { bank?: boolean; dashboard?: boolean; learn?: boolean }) {
  const { user, syncFailed, retrySync, error, refresh } = useAccountProgress()
  const [expanded, setExpanded] = useState(false)
  const [last] = useLocalValue('last', '')
  const selected = problems.find(p => p.slug === last) || problems[0]
  return <><header className="site-header">
    <div className="wrap relative flex h-full items-center justify-between">
      <Brand />
      <nav id="site-nav" aria-label="Main navigation" data-open={expanded}>
        <Link href="/problems" aria-current={bank ? 'page' : undefined} onClick={() => setExpanded(false)}>Problems</Link>
        <Link href={learnHref} aria-current={learn ? 'page' : undefined} onClick={() => setExpanded(false)}>Learn</Link>
        <Link href="/dashboard" aria-current={dashboard ? 'page' : undefined} onClick={() => setExpanded(false)}>Dashboard</Link>
        <Link href="/#how-it-works" onClick={() => setExpanded(false)}>How it works</Link>
        <Link href="/#faq" onClick={() => setExpanded(false)}>FAQ</Link>
      </nav>
      <div className="header-actions">
        <AccountMenu />
        {selected && <Button asChild variant="outline" className="editor-link"><Link href={'/problems/' + selected.slug}>
          <CodeXml size={17} /> Open editor
        </Link></Button>}
      </div>
      <button className="menu-toggle" aria-expanded={expanded} aria-controls="site-nav" aria-label={expanded ? 'Close menu' : 'Open menu'} onClick={() => setExpanded(!expanded)}>
        {expanded ? <X size={23} /> : <svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" strokeWidth="1.7"><path d="M2 7h18M2 15h18"/></svg>}
      </button>
    </div>
  </header>
  {user && (syncFailed || error) && <div role="alert" className="flex flex-wrap items-center justify-center gap-3 bg-amber-300/10 p-3 text-sm text-amber-200">
    {error ? 'Progress couldn’t load.' : 'Some changes haven’t synced. Check your drafts for conflicts.'}
    <button className="underline" onClick={() => error ? void refresh() : void retrySync()}>Retry</button>
  </div>}</>
}

export function StartButton({ problems }: CatalogProps) {
  const [last] = useLocalValue('last', '')
  const recent = problems.find(p => p.slug === last)
  if (!problems.length) return null
  return <Button asChild size="lg"><Link href={'/problems/' + (recent ?? problems[0]).slug}>
    {recent ? 'Continue coding' : 'Start coding'} <ArrowRight size={18} />
  </Link></Button>
}
