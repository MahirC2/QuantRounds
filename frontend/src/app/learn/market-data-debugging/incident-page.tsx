import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { MarketDataDebugging } from '@/components/market-data-debugging'
import { pathHref } from '@/lib/learning-path'
import { debuggingIncidents, marketDataDebuggingSlug, marketDataRecoveryDebuggingSlug, type DebuggingSlug } from '@/lib/market-data-debugging'
import { marketDataCapstoneHref, marketDataCapstoneSlug } from '@/lib/market-data-replay'
import { marketDataRecoveryExercises, marketDataRecoveryId, marketDataRecoveryPlaylist } from '@/lib/practice-playlists'
import { getCatalog, lockedProblem } from '@/lib/problem-source'
import { getRequestProblem } from '@/lib/server-question-access'
import { QuestionPaywall } from '@/components/question-paywall'
import '../path.css'
import './debugging.css'

export async function DebuggingIncidentPage({ slug, searchParams }: {
  slug: DebuggingSlug; searchParams: Promise<{ path?: string | string[] }>
}) {
  await connection()
  const [problems, problem, params] = await Promise.all([getCatalog(), getRequestProblem(slug), searchParams])
  if (problem === undefined || (problems && !problems.some(item => item.slug === slug))) notFound()

  const first = problems?.find(item => item.slug === marketDataDebuggingSlug)
  const recovery = problems?.find(item => item.slug === marketDataRecoveryDebuggingSlug)
  const capstone = problems?.find(item => item.slug === marketDataCapstoneSlug)
  const recoveryPlaylist = params.path === marketDataRecoveryId
  const previous = recoveryPlaylist ? marketDataRecoveryPlaylist
    : slug === marketDataRecoveryDebuggingSlug && first
    ? { href: debuggingIncidents[marketDataDebuggingSlug].href, title: first.title }
    : capstone ? { href: marketDataCapstoneHref, title: capstone.title } : { href: pathHref, title: 'Quant Developer Path' }
  const exercises = recoveryPlaylist ? marketDataRecoveryExercises(problems ?? []) : []
  const following = exercises[exercises.findIndex(exercise => exercise.slug === slug) + 1]
  const next = recoveryPlaylist
    ? following ?? { ...marketDataRecoveryPlaylist, label: 'Back to playlist' }
    : slug === marketDataDebuggingSlug && recovery
      ? { href: debuggingIncidents[marketDataRecoveryDebuggingSlug].href, title: recovery.title } : undefined

  return <>
    <Header learn />
    <main>{problem === lockedProblem
      ? <QuestionPaywall title={problems?.find(item => item.slug === slug)?.title ?? 'Market data debugging'} />
      : problems && problem
      ? <MarketDataDebugging key={slug} slug={slug} title={problem.title} starter={problem.starter}
        reference={problem.reference} previous={previous} next={next} recoveryPlaylist={recoveryPlaylist} />
      : <BankNotice unavailable />}</main>
  </>
}
