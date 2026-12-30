import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { BankNotice } from '@/components/bank-notice'
import { Header } from '@/components/catalog'
import { Button } from '@/components/ui/button'
import { pathHref } from '@/lib/learning-path'
import { orderBookPerformanceSlug } from '@/lib/performance-lab'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'

export const metadata = {
  title: 'C++ Performance Lab',
  description: 'Optimize order book updates and compare throughput and p99 latency against a fixed C++ baseline.',
}

export default async function PerformanceLabPage() {
  await connection()
  const problems = await getCatalog()
  const exercise = problems?.find(problem => problem.slug === orderBookPerformanceSlug)
  if (problems && !exercise) notFound()

  return <>
    <Header problems={problems ?? []} learn />
    <main>{exercise ? <div className="wrap learning-path">
      <Link href={pathHref} className="path-related path-back">
        <ArrowLeft size={15} aria-hidden="true" /> Quant Developer Path
      </Link>
      <section className="path-hero" aria-labelledby="performance-lab-title">
        <div>
          <h1 id="performance-lab-title">C++ Performance Lab</h1>
          <p>Improve the cost of applying order book updates. Check your implementation against the same workload as the
            map-based baseline and explain the trade-off you made.</p>
        </div>
        <div className="path-progress justify-items-start">
          <h2>{exercise.title}</h2>
          <p>Both books receive 32,768 updates per pass. Native Judge0 checks correctness and then runs three paired trials.</p>
          <Button asChild><Link href={'/problems/' + exercise.slug}>
            Open C++ editor <ArrowRight size={16} aria-hidden="true" />
          </Link></Button>
        </div>
      </section>
      <section className="path-module path-lesson" aria-labelledby="measurements-title">
        <h2 id="measurements-title" className="text-xl font-semibold">Read the benchmark</h2>
        <p><strong>Throughput</strong> is the number of updates processed per second in a bulk pass.</p>
        <p><strong>p99 update latency</strong> is the duration that 99% of timed updates finish within. A separate pass times each
          update, and the samples include clock overhead.</p>
        <p>Submit with native Judge0 to see the median and individual trials. Compare the two books within the same run
          and repeat the experiment to see how much the results vary.</p>
      </section>
    </div> : <BankNotice unavailable />}</main>
  </>
}
