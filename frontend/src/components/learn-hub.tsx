'use client'

import Link from 'next/link'
import { ArrowRight, ChartCandlestick, CodeXml } from 'lucide-react'
import { exerciseProgress, pathHref } from '@/lib/learning-path'
import { developmentRoadmap, roadmapQuestions, tradingRoadmap } from '@/lib/learner-roadmap'
import { marketDataRecoveryPlaylist, tradingFundamentalsPlaylist } from '@/lib/practice-playlists'
import type { ProblemSummary } from '@/lib/problems'
import { roadmapHref, roadmapQuestionQuery } from '@/lib/roadmap-navigation'
import { quantTraderHref } from '@/lib/quant-trader'
import { useAccountProgress, useLocalValue, useProgress } from '@/lib/storage'
import { useTraderProgress } from '@/lib/trader-progress'
import { Button } from './ui/button'

const number = new Intl.NumberFormat('en-US')
const tradingQuestions = roadmapQuestions(tradingRoadmap)

function RoleCard({ name, title, description, icon: Icon, href, progress, ready, started, next }: {
  name: string; title: string; description: string; icon: typeof CodeXml; href: string
  progress: { solved: number; total: number }; ready: boolean; started: boolean; next?: { title: string; href: string }
}) {
  const label = `${started ? 'Continue' : 'Start'} ${name} practice`
  return <section className="learn-role" aria-labelledby={`${name}-role`}>
    <Icon size={25} className="learn-role-icon" aria-hidden="true" />
    <h2 id={`${name}-role`}>{title}</h2>
    <p>{description}</p>
    {ready && progress.total > 0 && <div className="learn-role-progress">
      <span>{number.format(progress.solved)} / {number.format(progress.total)} questions completed</span>
      <progress value={progress.solved} max={progress.total} aria-label={title + ' progress'} />
    </div>}
    {ready && next && <p className="learn-next">Next exercise <strong>{next.title}</strong></p>}
    <div className="learn-actions">
      {ready && next && <Button asChild><Link href={next.href} prefetch={false}>
        {label} <ArrowRight size={15} aria-hidden="true" />
      </Link></Button>}
      <Button asChild variant={ready && next ? 'outline' : 'default'}><Link href={href}>Open {name} lessons</Link></Button>
    </div>
  </section>
}

export function LearnHub({ catalog }: { catalog: ProblemSummary[] | null }) {
  const { ready, error } = useAccountProgress()
  const [last] = useLocalValue('last', '')
  const codingQuestions = roadmapQuestions(developmentRoadmap(catalog ?? []))
  const activity = useProgress(catalog ?? [])
  const developer = exerciseProgress(codingQuestions, activity.solved)
  const { solved, attempted } = useTraderProgress()
  const trader = exerciseProgress(tradingQuestions, solved)

  return <>
    <header className="learn-intro">
      <h1>Learn</h1>
      <p>Choose a role or work through a playlist focused on one skill.</p>
      <Link className="path-related" href={roadmapHref}>Explore the learning roadmap <ArrowRight size={15} aria-hidden="true" /></Link>
    </header>
    <div className="learn-roles">
      <RoleCard name="developer" title="Quant Developer Path" icon={CodeXml} href={pathHref}
        description="Build trading systems in C++ with performance, networking, and order book exercises."
        progress={developer} ready={!!catalog && ready && !error}
        started={developer.solved > 0 || codingQuestions.some(({ slug }) => slug === last || activity.practiced.has(slug) || activity.attempted.has(slug))}
        next={developer.next && {
          title: developer.next.title,
          href: developer.next.href + roadmapQuestionQuery('tree', 'development', developer.next.stage, developer.next.page),
        }} />
      <RoleCard name="trader" title="Quant Trader Path" icon={ChartCandlestick} href={quantTraderHref}
        description="Price uncertainty, manage inventory, and quote a simulated market."
        progress={trader} ready={ready && !error}
        started={trader.solved > 0 || tradingQuestions.some(({ slug }) => attempted.has(slug))}
        next={trader.next && {
          title: trader.next.title,
          href: trader.next.href + roadmapQuestionQuery('tree', 'trading', trader.next.stage, trader.next.page),
        }} />
    </div>
    <section className="learn-playlists" aria-labelledby="playlists-title">
      <h2 id="playlists-title">Practice playlists</h2>
      <ul>
        {[marketDataRecoveryPlaylist, tradingFundamentalsPlaylist].map(playlist => <li key={playlist.href}>
          <Link href={playlist.href}>
            <div><span>{playlist.role}</span><h3>{playlist.title}</h3><p>{playlist.description}</p></div>
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
    </section>
  </>
}
