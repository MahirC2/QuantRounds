export const orderBookPerformanceSlug = 'order-book-performance'
export const performanceLabHref = '/learn/performance-lab'

export type PerformanceSample = { updatesPerSecond: number; p99Ns: number }
export type Benchmark = { workload: 'order-book-v1'; baseline: PerformanceSample[]; candidate: PerformanceSample[] }

function trials(payload: unknown): PerformanceSample[] | undefined {
  if (!Array.isArray(payload) || payload.length !== 3) return
  const samples: PerformanceSample[] = []
  for (const sample of payload) {
    if (!sample || typeof sample !== 'object') return
    const { updatesPerSecond, p99Ns } = sample
    if (!Number.isSafeInteger(updatesPerSecond) || updatesPerSecond < 1 || updatesPerSecond > 32_768_000_000_000 ||
      !Number.isSafeInteger(p99Ns) || p99Ns < 0 || p99Ns > 3_000_000_000) return
    samples.push({ updatesPerSecond, p99Ns })
  }
  return samples
}

export function benchmarkView(payload: unknown): Benchmark | undefined {
  if (!payload || typeof payload !== 'object') return
  const { workload, baseline, candidate } = payload as Record<string, unknown>
  if (workload !== 'order-book-v1') return
  const referenceTrials = trials(baseline)
  const candidateTrials = trials(candidate)
  if (referenceTrials && candidateTrials) return { workload, baseline: referenceTrials, candidate: candidateTrials }
}
