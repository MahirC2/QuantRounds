import type { Benchmark, PerformanceSample } from '@/lib/performance-lab'

const rateFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 })
const latencyFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })

function latency(ns: number) {
  return ns >= 1000 ? latencyFormat.format(ns / 1000) + ' μs' : latencyFormat.format(ns) + ' ns'
}

function median(samples: PerformanceSample[], key: keyof PerformanceSample) {
  return samples.map(sample => sample[key]).sort((a, b) => a - b)[1]
}

function trial(sample: PerformanceSample) {
  return `${rateFormat.format(sample.updatesPerSecond)} /s · ${latency(sample.p99Ns)}`
}

export function PerformanceComparison({ benchmark: { baseline, candidate } }: { benchmark: Benchmark }) {
  return <section className="mt-4 border-t border-border pt-4" aria-label="Performance benchmark">
    <h4 className="text-sm font-semibold text-foreground">Order book benchmark</h4>
    <p className="mt-1">Median of three trials on the same runner.</p>
    <table className="my-3 w-full border-collapse text-left text-xs tabular-nums">
      <thead className="text-muted-foreground"><tr><th scope="col" className="py-1 pr-2">Metric</th>
        <th scope="col" className="py-1 pr-2">Map baseline</th><th scope="col" className="py-1">Your book</th></tr></thead>
      <tbody className="text-foreground">
        <tr className="border-t border-border"><th scope="row" className="py-2 pr-2 font-medium">Updates/s</th>
          <td className="py-2 pr-2">{rateFormat.format(median(baseline, 'updatesPerSecond'))}</td>
          <td className="py-2 text-primary">{rateFormat.format(median(candidate, 'updatesPerSecond'))}</td></tr>
        <tr className="border-t border-border"><th scope="row" className="py-2 pr-2 font-medium">p99 latency</th>
          <td className="py-2 pr-2">{latency(median(baseline, 'p99Ns'))}</td>
          <td className="py-2 text-primary">{latency(median(candidate, 'p99Ns'))}</td></tr>
      </tbody>
    </table>
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer text-primary">Individual trials</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {baseline.map((sample, index) => <li key={index}>Map {trial(sample)} · Yours {trial(candidate[index])}</li>)}
      </ol>
    </details>
    <p className="mt-3">Explain which change affected the timings and what it cost in memory. Run again to check how much the measurements vary.</p>
  </section>
}
