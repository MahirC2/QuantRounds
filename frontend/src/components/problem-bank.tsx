'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Bookmark, ChartCandlestick, Check, ChevronDown, CodeXml, RotateCcw, Search, SearchX, X } from 'lucide-react'
import { difficulties, type ProblemSummary } from '@/lib/problems'
import { filterProblems, filterQuery, readFilters, statusOf, statuses, topicsOf, tracks, type Filters, type Progress } from '@/lib/problem-filter'
import { quantTraderHref } from '@/lib/quant-trader'
import { questionBank, traderQuestions, type BankQuestion } from '@/lib/question-bank'
import { useLocalValue, useProblemFlags, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { Difficulty, SaveButton } from './problem-meta'

const trackLabels = { development: 'Development', trading: 'Trading' }
const tradingStatuses = statuses.filter(status => status !== 'Practiced')

function Choice({ label, options, value, change }: {
  label: string; options: readonly string[]; value: string; change: (choice: string) => void
}) {
  return <label className="bank-choice" data-active={!!value}>
    <select aria-label={label} value={value} onChange={event => change(event.target.value)}>
      <option value="">{label}</option>
      {options.map(option => <option key={option}>{option}</option>)}
    </select>
    <ChevronDown aria-hidden="true" size={14} />
  </label>
}

function Status({ value }: { value: ReturnType<typeof statusOf> }) {
  return <span className="bank-status" data-status={value}>
    {value === 'Solved' ? <Check size={14} aria-hidden="true" /> : <span aria-hidden="true" />}
    {value}
  </span>
}

function CodingBookmark({ problem }: { problem: ProblemSummary }) {
  const flags = useProblemFlags(problem.slug)
  return <SaveButton title={problem.title} {...flags} />
}

function BankRow({ question, query, progress, toggleTraderSaved }: {
  question: BankQuestion; query: string; progress: Progress; toggleTraderSaved: (id: string) => void
}) {
  const { track, title, topic, slug } = question
  const trading = track === 'trading'
  const href = trading
    ? quantTraderHref + (query ? query + '&from=bank' : '?from=bank') + '#' + question.id
    : '/problems/' + slug + query
  const status = statusOf(slug, progress)

  return <tr className="bank-row">
    <th scope="row" className="bank-question">
      <div className="bank-question-title">
        <span className="bank-question-icon" data-track={track} aria-hidden="true">
          {trading ? <ChartCandlestick size={17} /> : <CodeXml size={17} />}
        </span>
        <Link prefetch={false} href={href}>{title}</Link>
      </div>
      <div className="bank-mobile-details">
        <span>{trading ? trackLabels.trading : 'C++'}</span>
        <span>{topic}</span>
        {!trading && <Difficulty level={question.difficulty} />}
        <Status value={status} />
      </div>
    </th>
    <td className="bank-detail"><span className="bank-topic">{topic}</span></td>
    <td className="bank-detail"><span className="bank-track" data-track={track}>{trackLabels[track]}</span></td>
    <td className="bank-detail">{trading ? <span className="bank-unrated">Unrated</span> : <Difficulty level={question.difficulty} />}</td>
    <td className="bank-detail"><Status value={status} /></td>
    <td className="bank-bookmark">
      {trading ? <SaveButton title={title} saved={progress.saved.has(slug)} toggleSaved={() => toggleTraderSaved(question.id)} />
        : <CodingBookmark problem={question} />}
    </td>
  </tr>
}

export function ProblemBank({ problems }: { problems: ProblemSummary[] | null }) {
  const params = useSearchParams()
  const catalog = problems ?? []
  const questions = questionBank(catalog)
  const allTopics = topicsOf(questions)
  const filters = readFilters(params, allTopics)
  const topics = topicsOf(questions.filter(question => !filters.track || question.track === filters.track))
  const codingProgress = useProgress(catalog)
  const tradingProgress = useTraderProgress()
  const [traderSaved, saveTrader] = useLocalValue('quant-trader:saved-drills', '')
  const savedDrills = new Set(traderSaved.split(','))
  const progress = {
    solved: new Set(codingProgress.solved),
    saved: new Set(codingProgress.saved),
    attempted: new Set(codingProgress.attempted),
    practiced: codingProgress.practiced,
  }
  for (const { id, slug } of traderQuestions) {
    if (tradingProgress.solved.has(id)) progress.solved.add(slug)
    if (tradingProgress.attempted.has(id)) progress.attempted.add(slug)
    if (savedDrills.has(id)) progress.saved.add(slug)
  }

  const matches = filterProblems(questions, filters, progress)
  const query = filterQuery(filters)
  const hasFilters = Boolean(filterQuery({ ...filters, track: '' }))
  const counts = { '': questions.length, development: catalog.length, trading: traderQuestions.length }
  const emptySaved = filters.saved && !questions.some(question =>
    (!filters.track || question.track === filters.track) && progress.saved.has(question.slug))
  const missingCoding = problems === null && filters.track !== 'trading'

  function toggleTraderSaved(id: string) {
    saveTrader(previous => {
      const saved = new Set(previous.split(',').filter(Boolean))
      if (saved.has(id)) saved.delete(id)
      else saved.add(id)
      return [...saved].join(',')
    })
  }

  function update(change: Partial<Filters> | null) {
    const current = readFilters(new URLSearchParams(window.location.search), allTopics)
    const next = change ? { ...current, ...change } : { track: current.track }
    window.history.replaceState(null, '', '/problems' + filterQuery(next))
  }

  function selectTrack(track: Filters['track']) {
    const trackTopics = topicsOf(questions.filter(question => !track || question.track === track))
    update({
      track,
      topic: trackTopics.includes(filters.topic) ? filters.topic : '',
      difficulty: track === 'trading' ? '' : filters.difficulty,
      status: track === 'trading' && filters.status === 'Practiced' ? '' : filters.status,
      sort: track === 'trading' && filters.sort === 'Difficulty' ? '' : filters.sort,
    })
  }

  return <div className="wrap bank">
    <div className="bank-heading">
      <div>
        <h1>Question bank</h1>
        <p>C++ challenges and trading drills for quant interview practice.</p>
      </div>
      <div className="bank-progress">
        <div>
          <span><Check size={15} aria-hidden="true" /> Your progress</span>
          <span><strong>{progress.solved.size}</strong> / {questions.length} solved</span>
        </div>
        <progress aria-label="Solved questions" max={questions.length} value={progress.solved.size} />
      </div>
    </div>

    <div className="bank-controls">
      <div className="bank-scopes" role="group" aria-label="Question track">
        {(['', ...tracks] as const).map(track => <button key={track} type="button" aria-pressed={filters.track === track}
          onClick={() => selectTrack(track)}>
          {track ? trackLabels[track] : 'All'} <span aria-hidden="true">{counts[track]}</span>
        </button>)}
      </div>
      <div className="bank-tools" role="search" aria-label="Filter questions">
        <div className="bank-search">
          <Search size={17} aria-hidden="true" />
          <input aria-label="Search questions" placeholder="Search questions or keywords" autoComplete="off" maxLength={120}
            value={filters.q} onChange={event => update({ q: event.target.value })}
            onKeyDown={event => { if (event.key === 'Escape') update({ q: '' }) }} />
          {filters.q && <button type="button" aria-label="Clear search" onClick={() => update({ q: '' })}><X size={16} /></button>}
        </div>
        <Choice label="All topics" options={topics.includes(filters.topic) || !filters.topic ? topics : [...topics, filters.topic]}
          value={filters.topic} change={topic => update({ topic })} />
        {filters.track !== 'trading' && <Choice label="Difficulty" options={difficulties} value={filters.difficulty}
          change={difficulty => update({ difficulty })} />}
        <Choice label="Status" options={filters.track === 'trading' ? tradingStatuses : statuses} value={filters.status}
          change={status => update({ status })} />
        <button type="button" className="bank-saved" aria-pressed={filters.saved} onClick={() => update({ saved: !filters.saved })}>
          <Bookmark size={16} fill={filters.saved ? 'currentColor' : 'none'} aria-hidden="true" /> Saved
        </button>
      </div>
    </div>

    {missingCoding && <p className="bank-notice">C++ challenges are temporarily unavailable.
      {' '}<button type="button" onClick={() => window.location.reload()}>Retry</button>
    </p>}

    <div className="bank-results">
      <span role="status">{matches.length} of {counts[filters.track]} {counts[filters.track] === 1 ? 'question' : 'questions'}</span>
      {hasFilters && <button type="button" onClick={() => update(null)}><RotateCcw size={13} aria-hidden="true" /> Clear filters</button>}
      <Choice label="Sort by" options={filters.track === 'trading' ? ['Title'] : ['Title', 'Difficulty']}
        value={filters.sort} change={sort => update({ sort })} />
    </div>

    {matches.length ? <div className="bank-list">
      <table className="bank-table" aria-label="Practice questions">
        <thead><tr>
          <th scope="col">Question</th>
          <th scope="col" className="bank-detail">Topic</th>
          <th scope="col" className="bank-detail">Track</th>
          <th scope="col" className="bank-detail">Difficulty</th>
          <th scope="col" className="bank-detail">Status</th>
          <th scope="col" className="bank-bookmark"><Bookmark size={15} aria-hidden="true" /><span className="sr-only">Save</span></th>
        </tr></thead>
        <tbody>{matches.map(question => <BankRow key={question.slug} question={question} query={query} progress={progress}
          toggleTraderSaved={toggleTraderSaved} />)}</tbody>
      </table>
    </div> : <div className="bank-list bank-empty">
      {emptySaved ? <Bookmark size={24} aria-hidden="true" /> : <SearchX size={24} aria-hidden="true" />}
      <h2>{emptySaved ? 'No saved questions yet' : 'No matching questions'}</h2>
      <p>{emptySaved ? 'Bookmark a question to find it here.' : 'Try a different search or change your filters.'}</p>
    </div>}
  </div>
}
