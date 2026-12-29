'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowUpDown, Bookmark, CheckCircle2, ChevronDown, ChevronRight, Search, SearchX, X } from 'lucide-react'
import { difficulties, type ProblemSummary } from '@/lib/problems'
import { filterProblems, filterQuery, readFilters, statuses, topicsOf, type Filters } from '@/lib/problem-filter'
import { useProblemFlags, useProgress } from '@/lib/storage'
import { Difficulty, SaveButton } from './problem-meta'
import { TopicIcon } from './catalog'
import { Button } from './ui/button'

function Choice({ label, options, value, change }: {
  label: string; options: readonly string[]; value: string; change: (choice: string) => void
}) {
  return <label className="bank-choice" data-active={!!value}>
    <select aria-label={label} value={value} onChange={event => change(event.target.value)}>
      <option value="">{label}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
    <ChevronDown aria-hidden="true" size={15}/>
  </label>
}

function ProblemRow({ problem, query }: { problem: ProblemSummary; query: string }) {
  const flags = useProblemFlags(problem.slug)
  return <li className="bank-row">
    <TopicIcon topic={problem.topic} />
    <div className="min-w-0">
      <h2>
        <Link prefetch={false} href={'/problems/' + problem.slug + query}>{problem.title}</Link>
        {flags.solved && <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
          <CheckCircle2 size={14} aria-hidden="true"/> Solved
        </span>}
        {!flags.solved && (flags.attempted ? <span className="text-xs text-amber-300">Attempted</span>
          : flags.practiced && <span className="text-xs text-sky-300">Practiced</span>)}
      </h2>
      <p>{problem.summary}</p>
    </div>
    <span className="bank-topic">{problem.topic}</span>
    <Difficulty level={problem.difficulty} />
    <div className="flex items-center justify-end gap-4">
      <SaveButton title={problem.title} {...flags} />
      <ChevronRight size={16} aria-hidden="true" className="bank-arrow"/>
    </div>
  </li>
}

export function ProblemBank({ problems }: { problems: ProblemSummary[] }) {
  const params = useSearchParams()
  const topics = topicsOf(problems)
  const filters = readFilters(params, topics)
  const progress = useProgress(problems)
  const matches = filterProblems(problems, filters, progress)
  const query = filterQuery(filters)
  const emptySaved = filters.saved && !progress.saved.size
  const count = progress.solved.size
  // Preserve the view on refresh, back navigation and shared links without
  // refetching the entire bank or adding a history entry for each keystroke.
  function update(change: Partial<Filters> | null) {
    const query = change ? filterQuery({ ...filters, ...change }) : ''
    window.history.replaceState(null, '', '/problems' + query)
  }

  return <div className="wrap bank">
    <div className="bank-heading">
      <div>
        <h1>Problem bank</h1>
        <p>{problems.length} C++ challenges across {topics.length} topics</p>
      </div>
      <div className="bank-progress" title="Solved means an accepted submission on all public and hidden cases">
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-primary"/> Solved</span>
          <span className="tabular-nums"><strong>{count}</strong> / {problems.length}</span>
        </div>
        <progress aria-label="Solved problems" max={problems.length} value={count} />
      </div>
    </div>
    <div className="bank-tools" role="search" aria-label="Filter problems">
      <div className="bank-search">
        <Search size={18} aria-hidden="true" />
        <input aria-label="Search problems" placeholder="Search problems, topics or keywords"
          autoComplete="off" maxLength={120} value={filters.q}
          onChange={event => update({ q: event.target.value })}
          onKeyDown={event => { if (event.key === 'Escape') update({ q: '' }) }} />
        {filters.q && <button aria-label="Clear search" onClick={() => update({ q: '' })}><X size={17}/></button>}
      </div>
      <Choice label="All topics" options={topics} value={filters.topic} change={topic => update({ topic })}/>
      <Choice label="Difficulty" options={difficulties} value={filters.difficulty} change={difficulty => update({ difficulty })}/>
      <Choice label="Status" options={statuses} value={filters.status} change={status => update({ status })}/>
      <button className="bank-saved" aria-pressed={filters.saved} onClick={() => update({ saved: !filters.saved })}>
        <Bookmark size={16} fill={filters.saved ? 'currentColor' : 'none'} /> Saved
      </button>
    </div>
    <div className="bank-results">
      <span role="status">{matches.length} {matches.length === 1 ? 'problem' : 'problems'}</span>
      {query && <button onClick={() => update(null)}>Reset filters</button>}
      <label className="ml-auto flex items-center gap-1.5">
        <ArrowUpDown size={14} aria-hidden="true"/>
        <select aria-label="Sort by" value={filters.sort} onChange={event => update({ sort: event.target.value })}>
          <option value="">Default order</option>
          <option>Difficulty</option>
          <option>Title</option>
        </select>
      </label>
    </div>
    {matches.length > 0 ? <ul className="bank-list">
      {matches.map(problem => <ProblemRow key={problem.slug} problem={problem} query={query}/>)}
    </ul> : <div className="bank-list px-6 py-16 text-center">
      {emptySaved ? <Bookmark className="mx-auto mb-4 text-primary"/> : <SearchX className="mx-auto mb-4 text-primary"/>}
      <h2 className="text-xl">{emptySaved ? 'No saved problems yet' : 'No matching problems'}</h2>
      <p className="mt-2 mb-5 text-sm text-muted-foreground">
        {emptySaved ? 'Use the bookmark on a problem to keep it here.' : 'Try a different search or clear your filters.'}
      </p>
      <Button variant="outline" onClick={() => update(null)}>Show all problems</Button>
    </div>}
  </div>
}
