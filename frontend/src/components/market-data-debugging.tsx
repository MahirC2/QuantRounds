'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, SkipForward } from 'lucide-react'
import {
  debuggingIncidents, incidentInput, marketDataRecoveryDebuggingSlug, regressionCase, regressionInputLimit, replayIncident, type DebuggingSlug,
} from '@/lib/market-data-debugging'
import { recoveryPathHref } from '@/lib/practice-playlists'
import { createRunner } from '@/lib/runner'
import { useLocalValue, useProblemFlags } from '@/lib/storage'
import { Button } from './ui/button'

type ReplaySnapshot = ReturnType<typeof replayIncident>[number]['expected']

function bufferedText(snapshot: ReplaySnapshot) {
  return snapshot.buffered.length ? snapshot.buffered.map(sequence => '#' + sequence).join(', ') : 'none'
}

function IncidentReplay({ slug }: { slug: DebuggingSlug }) {
  const [visible, setVisible] = useState(0)
  const [arrivals] = useState(() => replayIncident(slug))
  const { bidPrice, replayPrompt } = debuggingIncidents[slug]
  const recovery = slug === marketDataRecoveryDebuggingSlug
  const current = arrivals[visible - 1]
  return <section className="debug-card" aria-labelledby="incident-replay">
    <div className="debug-heading">
      <div>
        <h2 id="incident-replay">Incident replay</h2>
        <p>{replayPrompt}</p>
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
      {current ? <>Arrival {visible} of {arrivals.length} · {recovery
        ? <>Last applied expected #{current.expected.lastApplied}, observed #{current.observed.lastApplied}
          {' · '}Buffered expected {bufferedText(current.expected)}, observed {bufferedText(current.observed)}</>
        : <>Last sequence applied #{current.observed.lastApplied} · Bid {bidPrice} observed {current.observed.size}, expected {current.expected.size}</>}</>
        : 'Waiting for the first arrival.'}
    </p>
    <div className="debug-table" tabIndex={0} role="region" aria-label="Feed arrivals">
      <table>
        <thead><tr><th scope="col">Arrival</th><th scope="col">Seq</th><th scope="col">Update</th>
          <th scope="col">Expected</th><th scope="col">Observed</th></tr></thead>
        <tbody>
          {arrivals.slice(0, visible).map(({ update: [sequence, side, price, quantity], source, expected, observed }, i) => {
            const diverged = recovery
              ? expected.lastApplied !== observed.lastApplied || expected.buffered.join(',') !== observed.buffered.join(',')
              : expected.size !== observed.size
            return <tr key={i} data-diverged={diverged || undefined}>
              <th scope="row">{i + 1}</th><td>#{sequence}<small>{source}</small></td>
              <td>{side === 0 ? 'Bid' : 'Ask'} {price} · {quantity === 0 ? 'Remove' : quantity}</td>
              {[expected, observed].map((snapshot, column) => <td key={column}>
                {recovery ? <>#{snapshot.lastApplied}<small>Buffer: {bufferedText(snapshot)}</small></> : snapshot.size}
              </td>)}
            </tr>
          })}
          {!visible && <tr><td colSpan={5}>No arrivals yet</td></tr>}
        </tbody>
      </table>
    </div>
  </section>
}

type Comparison = { expected: string; buggy: string; fixed: string }

function RegressionCheck({ slug, starter, reference }: { slug: DebuggingSlug; starter: string; reference: string }) {
  const [input, setInput] = useLocalValue(slug + ':input', incidentInput(slug, 1))
  const [expected, setExpected] = useLocalValue(slug + ':expected', '')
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
        <p>{debuggingIncidents[slug].regressionPrompt}</p>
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
          <Button type="button" variant="outline" onClick={() => { setInput(incidentInput(slug)); clearResult() }}>Load incident trace</Button>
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

type IncidentLink = { href: string; title: string }

export function MarketDataDebugging({ slug, title, starter, reference, previous, next, recoveryPlaylist }: {
  slug: DebuggingSlug; title: string; starter: string; reference: string; previous: IncidentLink
  next?: IncidentLink & { label?: string }; recoveryPlaylist: boolean
}) {
  const { solved } = useProblemFlags(slug)
  const [notes, setNotes] = useLocalValue(slug + ':notes', '')
  const incident = debuggingIncidents[slug]
  const editorHref = '/problems/' + slug
  return <div className="wrap learning-path debug-page">
    <Link href={previous.href} className="path-related path-back">
      <ArrowLeft size={15} aria-hidden="true" /> {previous.title}
    </Link>
    <section className="path-hero" aria-labelledby="debug-title">
      <div>
        <h1 id="debug-title">{title}</h1>
        <p>{incident.brief} AI assistance is allowed. Use the trace to support your diagnosis.</p>
      </div>
      <div className="path-progress debug-patch">
        <h2>C++ patch</h2>
        <p>Routine tests pass on the starter. Submit your patch to check unseen gaps, duplicates, and late replies.</p>
        {solved && <span><CheckCircle2 size={15} aria-hidden="true" /> Patch accepted</span>}
        <Button asChild><Link href={recoveryPlaylist ? recoveryPathHref(editorHref) : editorHref}>
          Open C++ editor <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
    </section>
    <IncidentReplay slug={slug} />
    <RegressionCheck slug={slug} starter={starter} reference={reference} />
    <section className="debug-card debug-notes" aria-labelledby="incident-notes">
      <h2 id="incident-notes">Explain the fix</h2>
      <label htmlFor="debug-notes">Incident notes</label>
      <p id="debug-notes-help">{incident.notesPrompt} These notes stay in this browser.</p>
      <textarea id="debug-notes" aria-describedby="debug-notes-help" rows={4} maxLength={2000}
        value={notes} onChange={event => setNotes(event.target.value)} />
      <details>
        <summary>Review the diagnosis</summary>
        <p>{incident.diagnosis}</p>
      </details>
    </section>
    {solved && next && <section className="path-module path-capstone" aria-labelledby="next-incident">
      <h2 id="next-incident">{next.title}</h2>
      <Button asChild><Link href={next.href}>
        {next.label ?? 'Open next debugging exercise'} <ArrowRight size={16} aria-hidden="true" />
      </Link></Button>
    </section>}
  </div>
}
