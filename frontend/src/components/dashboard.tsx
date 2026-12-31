'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Bookmark, ChevronDown, ChevronRight, CloudUpload, Flame, LoaderCircle, Monitor } from 'lucide-react'
import { calendar, developerRating, gradingStats, overview, skillProfile, traderRating } from '@/lib/dashboard'
import { pathHref, pathModules, pathProblemHref, quantDeveloperProgress } from '@/lib/learning-path'
import { marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { filterQuery } from '@/lib/problem-filter'
import type { ProblemSummary } from '@/lib/problems'
import { useAccountProgress, useLocalValue, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { AccountMenu } from './account-menu'
import { TopicIcon } from './catalog'
import { saveLabels } from './draft-tools'
import { History } from './history'
import { SkillProfile } from './skill-profile'
import { Difficulty } from './problem-meta'
import { Button } from './ui/button'

type Props = { problems: ProblemSummary[] }
type Totals = ReturnType<typeof overview>['totals']
const labels: (keyof Totals)[] = ['Solved', 'Attempted', 'Practiced', 'Not started']
const colors = ['#58f6c2', '#f9b969', '#76b9ff', '#29323c']
const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })

function Breakdown({ totals, total }: { totals: Totals; total: number }) {
  const solved = totals.Solved / total * 100
  const attempted = solved + totals.Attempted / total * 100
  const practiced = attempted + totals.Practiced / total * 100
  return <section className="dash-panel breakdown">
    <h2>Problem progress</h2>
    <div className="breakdown-body">
      <div className="breakdown-ring" style={{ background: `conic-gradient(${colors[0]} ${solved}%,
        ${colors[1]} ${solved}% ${attempted}%, ${colors[2]} ${attempted}% ${practiced}%, ${colors[3]} ${practiced}%)` }}>
        <div><strong>{totals.Solved}<span> / {total}</span></strong>Solved</div>
      </div>
      <div className="breakdown-list">
        {labels.map((status, i) => <Link href={'/problems' + filterQuery({ status, track: 'development' })} key={status}>
          <span style={{ backgroundColor: colors[i] }} />{status}<strong>{totals[status]}</strong>
        </Link>)}
      </div>
    </div>
    <p>Passing public tests counts as practice. Submit your code and pass every case to solve a problem.</p>
  </section>
}

function Activity({ now }: { now: Date }) {
  const { counts, activity } = useAccountProgress()
  const { submissions, accepted, rate } = gradingStats(counts)
  const { days, streak } = calendar(activity, now)
  const [focus, setFocus] = useState<number>()
  const [hover, setHover] = useState<number>()
  const selected = days[hover ?? focus ?? days.length - 1]
  const description = (item: typeof selected) =>
    item.date + ' · ' + item.count + (item.count === 1 ? ' submission' : ' submissions')

  return <section className="dash-panel dash-activity">
    <div className="flex items-center justify-between gap-2">
      <h2>Grading activity</h2>
      <a href="#history" className="dash-shortcut">History <ArrowRight size={15}/></a>
    </div>
    <dl className="grade-stats">
      <div><dt>Submissions</dt><dd>{submissions}</dd></div>
      <div title={accepted + ' accepted out of ' + submissions + ' graded submissions'}>
        <dt>Acceptance</dt><dd>{rate === null ? '—' : rate + '%'}</dd>
      </div>
      <div><dt>Current streak</dt><dd><Flame size={20} className="text-orange-300"/>{streak} {streak === 1 ? 'day' : 'days'}</dd></div>
    </dl>
    <div className="activity-months" aria-hidden="true">
      {days.map(({ date }, i) => i % 7 === 0 && Number(date.slice(-2)) <= 7 && i <= 23 * 7
        ? <span key={date} style={{ gridColumn: i / 7 + 1 }}>{month.format(new Date(date))}</span> : null)}
    </div>
    <div className="activity-days" aria-label="Graded submissions by UTC day over 26 weeks" role="group"
      onMouseLeave={() => setHover(undefined)}>
      {days.map((item, i) => <button key={item.date} type="button" aria-label={description(item)}
        data-level={item.level} title={description(item)} tabIndex={(focus ?? days.length - 1) === i ? 0 : -1}
        onFocus={() => setFocus(i)} onMouseEnter={() => setHover(i)}
        onKeyDown={event => {
          const offsets: Record<string, number> = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }
          if (!Object.hasOwn(offsets, event.key)) return
          event.preventDefault()
          const next = i + offsets[event.key]
          const buttons = event.currentTarget.parentElement?.querySelectorAll('button')
          buttons?.[next]?.focus()
        }} />)}
    </div>
    <div className="activity-footer">
      <span>{description(selected)} UTC</span>
      <span>Less {[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level}/>)} More</span>
    </div>
  </section>
}

function GuestPractice({ next, returning }: { next: ProblemSummary; returning: boolean }) {
  const { providers, sessionUnavailable, refresh } = useAccountProgress()
  return <section className="dash-panel dash-next">
    <h2>{returning ? 'Continue practicing' : 'Try this problem'}</h2>
    <div className="flex items-center gap-3">
      <TopicIcon topic={next.topic} />
      <div>
        <h3><Link href={'/problems/' + next.slug}>{next.title}</Link></h3>
        <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          {next.topic} <Difficulty level={next.difficulty}/>
        </div>
      </div>
    </div>
    <p>{next.summary}</p>
    <Button asChild className="self-start"><Link href={'/problems/' + next.slug}>
      {returning ? 'Resume problem' : 'Start problem'} <ArrowRight size={16} />
    </Link></Button>
    <div className="guest-note">
      {providers.length ? <>
        <p>Sign in for synced drafts, activity streaks and submission history.</p>
        <AccountMenu invitation />
      </> : sessionUnavailable ? <>
        <p>Accounts are unavailable. You can still practice here.</p>
        <Button variant="outline" onClick={() => void refresh()}>Retry</Button>
      </> : <p>Sign-in is disabled on this server. Your drafts, bookmarks and progress stay in this browser.</p>}
    </div>
  </section>
}

function ImportDrafts({ problems }: Props) {
  const { guestDrafts, importDrafts } = useAccountProgress()
  const eligible = guestDrafts(problems.map(problem => problem.slug))
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const choices = eligible.filter(item => selected.includes(item.slug)).map(item => item.slug)
  if (!eligible.length && !notice && !busy) return null

  async function copy() {
    setBusy(true)
    setNotice('')
    try {
      const count = await importDrafts(choices)
      setNotice(`Imported ${count} of ${choices.length} drafts. ` +
        (count < choices.length ? 'Check your connection and review any conflicts.' : 'The originals are still in this browser.'))
      setSelected([])
    } catch {
      setNotice('Import interrupted. Check your drafts before trying again.')
    } finally {
      setBusy(false)
    }
  }

  return <aside className="dash-panel import-panel">
    {!!eligible.length && <details>
      <summary><CloudUpload size={19} className="text-primary"/>Import guest drafts ({eligible.length})<ChevronDown size={16} className="ml-auto"/></summary>
      <p>Choose which drafts from this browser to copy to your account. Import keeps the originals and skips existing account drafts.</p>
      <fieldset disabled={busy} className="my-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Choose drafts to import</legend>
        {eligible.map(({ slug }) => <label key={slug} className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-primary" checked={selected.includes(slug)}
            onChange={event => setSelected(event.target.checked ? [...selected, slug] : selected.filter(value => value !== slug))}/>
          {problems.find(problem => problem.slug === slug)?.title}
        </label>)}
      </fieldset>
      <Button disabled={!choices.length || busy} onClick={copy}>Import selected ({choices.length})</Button>
    </details>}
    <div role="status" className="text-sm text-muted-foreground">{busy ? 'Importing drafts…' : notice}</div>
  </aside>
}

function Personal({ problems }: Props) {
  const { user, items, status, counts, refresh } = useAccountProgress()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const progress = useProgress(problems)
  const developer = developerRating(problems, progress.solved, progress.firstAcceptedAt, now)
  const trading = useTraderProgress()
  const trader = traderRating(trading.firstCorrectAt, now)
  const skills = skillProfile(problems, progress.solved, trading.solved)
  const [last] = useLocalValue('last', '')
  const { totals, topics } = overview(problems, progress)
  const path = quantDeveloperProgress(pathModules(problems), problems.find(problem => problem.slug === marketDataCapstoneSlug), progress.solved)
  const find = (slug: string) => problems.find(problem => problem.slug === slug)
  const drafts = items.filter(item => item.draft !== null && find(item.slug))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  const recent = [...counts].sort((a, b) => Date.parse(b.lastSubmittedAt) - Date.parse(a.lastSubmittedAt))
  const resume = [find(last), ...drafts.map(item => find(item.slug)), ...recent.map(item => find(item.slug))]
    .find(problem => problem && !progress.solved.has(problem.slug))
  const next = resume ?? problems.find(p => !progress.solved.has(p.slug) && progress.saved.has(p.slug))
    ?? problems.find(p => !progress.solved.has(p.slug)) ?? problems[0]

  return <div className="wrap dashboard">
    <div className="dashboard-heading">
      <div>
        <h1>Your progress</h1>
        <p>{user ? <>Signed in as <strong>{user.displayName}</strong></> : <><Monitor size={16}/> Guest progress in this browser</>}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" asChild><Link href="/problems?saved=1"><Bookmark size={16}/> Saved ({progress.saved.size})</Link></Button>
        {user && <Button asChild><Link href={'/problems/' + next.slug} title={next.title}>
          {resume ? 'Resume' : 'Practice'} <ArrowRight size={16}/>
        </Link></Button>}
      </div>
    </div>
    {user && <ImportDrafts problems={problems}/>}
    {path.total > 0 && <section className="dash-panel dash-path" aria-labelledby="dash-path-title">
      <div>
        <h2 id="dash-path-title">Quant Developer Path</h2>
        <p>{path.solved} / {path.total} solved{path.next ? ' · Up next is ' + path.next.title : ' · Path complete'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" asChild><Link href={pathHref}>View path</Link></Button>
        {path.next && <Button asChild><Link href={pathProblemHref(path.next.slug)} prefetch={false}>
          Continue <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>}
      </div>
    </section>}
    <div className="dash-overview">
      <Breakdown totals={totals} total={problems.length}/>
      <SkillProfile skills={skills} developer={developer} trader={trader} guest={!user} />
      {user ? <Activity now={now} /> : <GuestPractice next={next} returning={!!resume} />}
    </div>
    <section aria-labelledby="topic-heading">
      <div className="dash-section-heading">
        <h2 id="topic-heading">Progress by topic</h2>
        <Link className="dash-shortcut" href="/problems">Problem bank <ArrowUpRight size={16}/></Link>
      </div>
      <div className="dash-topics">
        {topics.map(({ topic, total, solved }) => <Link key={topic} href={'/problems' + filterQuery({ topic, track: 'development' })}>
          <TopicIcon topic={topic}/>
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3>{topic}</h3>
              <span>{solved} / {total} <span className="sr-only">solved</span></span>
            </div>
            <span className="topic-bar"><span style={{ width: solved / total * 100 + '%' }}/></span>
          </div>
        </Link>)}
      </div>
    </section>
    {user && !!drafts.length && <section aria-labelledby="draft-heading">
      <div className="dash-section-heading"><h2 id="draft-heading">Your drafts</h2></div>
      <div className="dash-drafts">
        {drafts.map(({ slug }) => <Link key={slug} href={'/problems/' + slug} prefetch={false}>
          {find(slug)?.title}
          <span className={status.get(slug) === 'saved' ? 'text-muted-foreground' : 'text-amber-200'}>
            {saveLabels[status.get(slug) ?? 'saved']}
          </span>
          <ChevronRight size={15}/>
        </Link>)}
      </div>
    </section>}
    {user && <History problems={problems} onSessionExpired={refresh} onRefreshProgress={refresh}/>}
  </div>
}

export function Dashboard({ problems }: Props) {
  const { ready, error, user, refresh } = useAccountProgress()
  if (!ready) return <div className="wrap flex items-center gap-3 py-16 text-muted-foreground" role="status">
    <LoaderCircle size={18} className="animate-spin text-primary"/> Loading progress…
  </div>
  if (user && error) return <div className="wrap space-y-5 py-16" role="alert">
    <h1 className="text-2xl font-semibold">Couldn’t load your dashboard</h1>
    <Button onClick={() => void refresh()}>Try again</Button>
  </div>
  return <Personal key={user?.id ?? 'guest'} problems={problems}/>
}
