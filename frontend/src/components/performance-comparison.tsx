import { pairedLatency, performanceMedian, type Benchmark, type PairedLatency, type PerformanceSample } from '@/lib/performance-lab'
import styles from './performance-comparison.module.css'

const rateFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 })
const latencyFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const percentFormat = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })

function latency(ns: number) {
  return ns >= 1000 ? latencyFormat.format(ns / 1000) + ' μs' : latencyFormat.format(ns) + ' ns'
}

function trial(sample: PerformanceSample) {
  return `${rateFormat.format(sample.updatesPerSecond)} /s · ${latency(sample.p99Ns)}`
}

export function PerformanceComparison({ benchmark, passed, total, memoryKiB, best, example = false }: {
  benchmark: Benchmark; passed: number; total: number; memoryKiB?: number; best?: PairedLatency; example?: boolean
}) {
  const { baseline, candidate } = benchmark
  const { baselineNs, candidateNs } = pairedLatency(benchmark)
  const bestRatio = best && baselineNs > 0 ? best.candidateNs / best.baselineNs : undefined
  const divisor = baselineNs || 1
  const bars = [
    { label: 'Map baseline', time: latency(baselineNs), value: baselineNs / divisor, color: 'baseline' },
    { label: example ? 'Example implementation' : 'Your implementation', time: latency(candidateNs), value: candidateNs / divisor, color: 'candidate' },
  ]
  if (bestRatio !== undefined) bars.push({
    label: example ? 'Example best' : 'Personal best', time: percentFormat.format(bestRatio) + ' of baseline', value: bestRatio, color: 'best',
  })
  const maximum = Math.max(1, ...bars.map(bar => bar.value))

  return <section className={styles.card} aria-label={example ? 'Example performance benchmark' : 'Performance benchmark'}>
    {example
      ? <h2 className={styles.heading}>Example benchmark</h2>
      : <h4 className={styles.heading}>Order book benchmark</h4>}
    <p className={styles.intro}>{example ? 'Illustrative results for an order book submission.' : 'Median of three paired trials.'}</p>

    <figure className={styles.chart} aria-label="p99 update latency comparison">
      <figcaption>p99 update latency <span>Shorter bars are better</span></figcaption>
      <ul>
        {bars.map(bar => <li key={bar.label} data-series={bar.color}>
          <div className={styles.series}>
            <span>{bar.label}</span><strong>{bar.time}</strong>
          </div>
          <span className={styles.track} aria-hidden="true"><span style={{ width: bar.value / maximum * 100 + '%' }} /></span>
        </li>)}
      </ul>
      {bestRatio !== undefined && <p className={styles.note}>
        Bars are relative to each run’s paired baseline.{!example && ' Personal best is saved in this browser.'}
      </p>}
    </figure>

    <dl className={styles.stats}>
      <div><dt>Correctness checks</dt><dd>{passed} / {total} passed</dd></div>
      <div><dt>Throughput</dt><dd>{rateFormat.format(performanceMedian(candidate, 'updatesPerSecond'))} <small>updates/s</small></dd></div>
      <div><dt>p99 latency</dt><dd>{latency(candidateNs)}</dd></div>
      <div><dt>Peak run memory</dt><dd>{memoryKiB === undefined ? 'Unavailable' : latencyFormat.format(memoryKiB / 1024) + ' MiB'}</dd></div>
    </dl>
    <details className={styles.trials}>
      <summary>Individual trials</summary>
      <p>Throughput and p99 latency for each paired trial. Peak memory covers the full grader process.</p>
      <ol>
        {baseline.map((sample, index) => <li key={index}>Map {trial(sample)} · Yours {trial(candidate[index])}</li>)}
      </ol>
    </details>
  </section>
}
