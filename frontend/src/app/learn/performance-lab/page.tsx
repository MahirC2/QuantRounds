import Link from 'next/link'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { BankNotice } from '@/components/bank-notice'
import { BenchmarkPlanNote } from '@/components/benchmark-plan-note'
import { PerformanceComparison } from '@/components/performance-comparison'
import { QuestionNumber } from '@/components/problem-meta'
import { Header } from '@/components/catalog'
import { Button } from '@/components/ui/button'
import { pathHref } from '@/lib/learning-path'
import { orderBookPerformanceSlug, type Benchmark } from '@/lib/performance-lab'
import { getCatalog } from '@/lib/problem-source'
import '../path.css'

export const metadata = {
  title: 'C++ Performance Lab',
  description: 'Optimize order book updates and compare throughput and p99 latency against a fixed C++ baseline.',
}

const exampleBenchmark: Benchmark = {
  workload: 'order-book-v1',
  baseline: [
    { updatesPerSecond: 611_000, p99Ns: 1670 },
    { updatesPerSecond: 587_000, p99Ns: 1760 },
    { updatesPerSecond: 602_000, p99Ns: 1700 },
  ],
  candidate: [
    { updatesPerSecond: 1_220_000, p99Ns: 770 },
    { updatesPerSecond: 1_310_000, p99Ns: 710 },
    { updatesPerSecond: 1_280_000, p99Ns: 730 },
  ],
}

export default async function PerformanceLabPage() {
  await connection()
  const problems = await getCatalog()
  const exercise = problems?.find(problem => problem.slug === orderBookPerformanceSlug)
  if (problems && !exercise) notFound()

  return <>
    <Header learn />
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
          <QuestionNumber position={exercise.position} />
          <h2>{exercise.title}</h2>
          <p>Both books receive 32,768 updates per pass. Correctness is checked before the three paired benchmark trials.</p>
          <BenchmarkPlanNote />
          <Button asChild><Link href={'/problems/' + exercise.slug}>
            Open C++ editor <ArrowRight size={16} aria-hidden="true" />
          </Link></Button>
        </div>
      </section>
      <PerformanceComparison benchmark={exampleBenchmark} passed={13} total={13} memoryKiB={9216}
        best={{ baselineNs: 1660, candidateNs: 410 }} example />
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
