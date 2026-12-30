'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, SkipForward } from 'lucide-react'
import { pathHref } from '@/lib/learning-path'
import { incidentInput, marketDataDebuggingSlug, regressionCase, regressionInputLimit, replayIncident } from '@/lib/market-data-debugging'
import { marketDataCapstoneHref } from '@/lib/market-data-replay'
import { createRunner } from '@/lib/runner'
import { useLocalValue, useProblemFlags } from '@/lib/storage'
import { Button } from './ui/button'

const arrivals = replayIncident()
const sampleInput = '101, 106, 0, 99, 99, [\n  [101, 0, 99, 8]\n]'

function IncidentReplay() {
  const [visible, setVisible] = useState(0)
  const current = arrivals[visible - 1]
  return <section className="debug-card" aria-labelledby="incident-replay">
    <div className="debug-heading">
      <div>
        <h2 id="incident-replay">Incident replay</h2>
        <p>Step through the arrivals and compare the two book sizes at bid 99.</p>
      </div>
      <div className="debug-actions">
        <Button variant="outline" disabled={visible === 0} onClick={() => setVisible(0)}>
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </Button>
        <Button disabled={visible === arrivals.length} onClick={() => setVisible(count => count + 1)}>
          <SkipForward size={15} aria-hidden="true" /> Next arrival
        </Button>
      </div>
    </div>
    <p className="debug-status" role="status" aria-atomic="true">
      {current ? <>Arrival {visible} of {arrivals.length} · Last sequence applied #{current.lastApplied}
        {' · '}Bid 99 observed {current.observedSize}, expected {current.expectedSize}</>
        : 'Waiting for the first arrival.'}
    </p>
    <div className="debug-table" tabIndex={0} role="region" aria-label="Feed arrivals">
      <table>
        <thead><tr><th scope="col">Arrival</th><th scope="col">Seq</th><th scope="col">Update</th>
          <th scope="col">Expected</th><th scope="col">Observed</th></tr></thead>
        <tbody>
          {arrivals.slice(0, visible).map(({ update: [sequence, side, price, quantity], source, expectedSize, observedSize }, i) =>
            <tr key={i} data-diverged={expectedSize !== observedSize || undefined}>
              <th scope="row">{i + 1}</th><td>#{sequence}<small>{source}</small></td>
              <td>{side === 0 ? 'Bid' : 'Ask'} {price} · {quantity === 0 ? 'Remove' : quantity}</td>
              <td>{expectedSize}</td><td>{observedSize}</td>
            </tr>)}
          {!visible && <tr><td colSpan={5}>No arrivals yet</td></tr>}
        </tbody>
      </table>
    </div>
  </section>
}

type Comparison = { expected: string; buggy: string; fixed: string }

function RegressionCheck({ starter, reference }: { starter: string; reference: string }) {
  const [input, setInput] = useLocalValue('market-data-debugging:input', sampleInput)
  const [expected, setExpected] = useLocalValue('market-data-debugging:expected', '')
  const [runner] = useState(createRunner)
  const [result, setResult] = useState<Comparison>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => () => runner.dispose(), [runner])

  function clearResult() {
    setResult(undefined)
    setError('')
  }

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status) return
    clearResult()
    try {
      const test = regressionCase(input, expected)
      const [buggy] = await runner.run(starter, [test], message => setStatus('Starter · ' + message))
      const [fixed] = await runner.run(reference, [test], message => setStatus('Corrected handler · ' + message))
      setResult({ expected: test.expected, buggy, fixed })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check this replay.')
    } finally {
      setStatus('')
    }
  }

  const reproduces = result && result.fixed === result.expected && result.buggy !== result.expected
  return <section className="debug-card" aria-labelledby="regression-check">
    <div className="debug-heading">
      <div>
        <h2 id="regression-check">Build a regression case</h2>
        <p>Start with the incident trace or enter your own. Remove any arrivals that aren’t needed to reproduce the failure.</p>
      </div>
    </div>
    <form onSubmit={check} onChange={clearResult}>
      <fieldset disabled={!!status}>
        <label htmlFor="debug-input">Replay arguments</label>
        <p id="debug-input-help">First sequence, checkpoint, side (0 bid, 1 ask), low price, high price, then the deliveries as JSON.
          Each delivery is [sequence, side, price, quantity].</p>
        <textarea id="debug-input" aria-describedby="debug-input-help" value={input}
          onChange={event => setInput(event.target.value)} maxLength={regressionInputLimit} rows={7} required spellCheck={false} />
        <label htmlFor="debug-depth">Expected depth</label>
        <input id="debug-depth" value={expected} onChange={event => setExpected(event.target.value)}
          aria-describedby="debug-depth-help" required inputMode="text" maxLength={16} />
        <p id="debug-depth-help">Enter -1 if the book cannot reach the checkpoint.</p>
        <div className="debug-actions">
          <Button type="submit">Check regression</Button>
          <Button type="button" variant="outline" onClick={() => { setInput(incidentInput); clearResult() }}>Load incident trace</Button>
        </div>
      </fieldset>
    </form>
    {status && <div className="debug-feedback">
      <p role="status">{status}</p>
      <Button size="sm" variant="outline" onClick={() => runner.dispose()}>Stop</Button>
    </div>}
    {error && <p className="debug-feedback debug-error" role="alert">{error}</p>}
    {result && <div className="debug-feedback" role="status">
      <strong data-reproduces={reproduces || undefined}>{reproduces ? 'Regression reproduced'
        : result.fixed !== result.expected ? 'Check your expected depth' : 'This replay does not reproduce the bug'}</strong>
      <p>Expected {result.expected} · Starter returned {result.buggy} · Corrected handler returned {result.fixed}</p>
    </div>}
  </section>
}

export function MarketDataDebugging({ starter, reference, capstoneAvailable }: {
  starter: string; reference: string; capstoneAvailable: boolean
}) {
  const { solved } = useProblemFlags(marketDataDebuggingSlug)
  const [notes, setNotes] = useLocalValue('market-data-debugging:notes', '')
  return <div className="wrap learning-path debug-page">
    <Link href={capstoneAvailable ? marketDataCapstoneHref : pathHref} className="path-related path-back">
      <ArrowLeft size={15} aria-hidden="true" /> {capstoneAvailable ? 'Market Data Capstone' : 'Quant Developer Path'}
    </Link>
    <section className="path-hero" aria-labelledby="debug-title">
      <div>
        <h1 id="debug-title">The Bid That Came Back</h1>
        <p>A feed handler reports depth at a price the exchange removed. Find the first divergence, write a regression case,
          and patch the C++ handler. AI assistance is allowed. Use the trace to support your diagnosis.</p>
      </div>
      <div className="path-progress debug-patch">
        <h2>C++ patch</h2>
        <p>Routine tests pass on the starter. Submit your patch to check unseen gaps, duplicates, and late replies.</p>
        {solved && <span><CheckCircle2 size={15} aria-hidden="true" /> Patch accepted</span>}
        <Button asChild><Link href={'/problems/' + marketDataDebuggingSlug}>
          Open C++ editor <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
    </section>
    <IncidentReplay />
    <RegressionCheck starter={starter} reference={reference} />
    <section className="debug-card debug-notes" aria-labelledby="incident-notes">
      <h2 id="incident-notes">Explain the fix</h2>
      <label htmlFor="debug-notes">Incident notes</label>
      <p id="debug-notes-help">Record the first divergent arrival, its sequence number, the expected and observed depths,
        and the rule your patch restores. Name one more case you would check. These notes stay in this browser.</p>
      <textarea id="debug-notes" aria-describedby="debug-notes-help" rows={4} maxLength={2000}
        value={notes} onChange={event => setNotes(event.target.value)} />
      <details>
        <summary>Review the diagnosis</summary>
        <p>Arrival 7 repeats sequence #103 after the book has applied #106. Bid 99 should stay at zero, but the starter writes
          the old size of five. The patch discards sequences below the next expected sequence before they can touch the book.
          Try another trace where the late copy is a removal and the book has since restored the level.</p>
      </details>
    </section>
  </div>
}
