'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Activity, ChartNoAxesColumn, CodeXml, Layers, Network, Radio, Repeat2, X } from 'lucide-react'
import { learnHref } from '@/lib/learning-path'
import { roadmapHref } from '@/lib/roadmap-navigation'
import type { ProblemSummary } from '@/lib/problems'
import { useAccountProgress, useLocalValue } from '@/lib/storage'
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

export function Header({ problems, bank = false, dashboard = false, learn = false, roadmap = false }:
  { problems: ProblemSummary[]; bank?: boolean; dashboard?: boolean; learn?: boolean; roadmap?: boolean }) {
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
        <Link href={roadmapHref} aria-current={roadmap ? 'page' : undefined} onClick={() => setExpanded(false)}>Roadmap</Link>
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
