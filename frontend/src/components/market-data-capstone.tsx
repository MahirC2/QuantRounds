'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { pathHref } from '@/lib/learning-path'
import { marketDataDebuggingHref } from '@/lib/market-data-debugging'
import {
  liveTape, marketDataCapstoneSlug, priceBandDepth, replayCheckpoint, replayStart, requestReplay, startReplay, stepLive,
} from '@/lib/market-data-replay'
import { marketDataRecoveryPlaylist, recoveryPathHref } from '@/lib/practice-playlists'
import { useProblemFlags } from '@/lib/storage'
import { Button } from './ui/button'

function Ladder({ title, levels, scale, descending }: {
  title: string
  levels: ReadonlyMap<number, number>
  scale: number
  descending?: boolean
}) {
  const sorted = [...levels].sort(([a], [b]) => descending ? b - a : a - b)
  return <table className="replay-ladder" data-bid={descending || undefined}>
    <caption>{title}</caption>
    <thead><tr><th scope="col">Price</th><th scope="col">Size</th></tr></thead>
    <tbody>
      {sorted.length ? sorted.map(([price, quantity]) => <tr key={price}>
        <th scope="row">{price}</th>
        <td>
          <span aria-hidden="true" className="replay-size" style={{ width: 100 * quantity / scale + '%' }} />
          <span>{quantity}</span>
        </td>
      </tr>) : <tr><td colSpan={2} className="replay-empty">No levels</td></tr>}
    </tbody>
  </table>
}

export function MarketDataCapstone({ debuggingAvailable, recoveryPlaylist }: { debuggingAvailable: boolean; recoveryPlaylist: boolean }) {
  const [replay, setReplay] = useState(startReplay)
  const [playing, setPlaying] = useState(false)
  const { solved } = useProblemFlags(marketDataCapstoneSlug)
  const liveExhausted = replay.received >= liveTape.length
  const running = playing && !liveExhausted
  const gap = replay.pending.size > 0
  const complete = replay.nextSequence === replayCheckpoint + 1
  const [bids, asks] = replay.book
  const scale = Math.max(1, ...bids.values(), ...asks.values())
  const depth = priceBandDepth(bids, 98, 100)
  const editorHref = '/problems/' + marketDataCapstoneSlug

  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setReplay(stepLive), 720)
    return () => window.clearInterval(timer)
  }, [running])

  return <div className="wrap learning-path replay-page">
    <Link href={recoveryPlaylist ? marketDataRecoveryPlaylist.href : pathHref} className="path-related path-back">
      <ArrowLeft size={15} aria-hidden="true" /> {recoveryPlaylist ? marketDataRecoveryPlaylist.title : 'Quant Developer Path'}
    </Link>
    <section className="path-hero" aria-labelledby="capstone-title">
      <div>
        <h1 id="capstone-title">Market Data Capstone</h1>
        <p>Replay an exchange feed, request missing updates, and reconstruct both sides of the book in sequence order.</p>
      </div>
      <div className="path-progress replay-brief">
        <div className="path-progress-heading">
          <h2>C++ challenge</h2>
          {solved && <span className="replay-solved"><CheckCircle2 size={15} aria-hidden="true" /> Solved</span>}
        </div>
        <p>Rebuild the book through a requested checkpoint and return the depth on one side within a price band.</p>
        <Button asChild><Link href={recoveryPlaylist ? recoveryPathHref(editorHref) : editorHref}>
          Open C++ editor <ArrowRight size={16} aria-hidden="true" />
        </Link></Button>
      </div>
    </section>

    <section className="replay-workbench" aria-labelledby="replay-title">
      <div className="replay-header">
        <div>
          <h2 id="replay-title">Feed replay</h2>
          <p>Start at sequence {replayStart} and catch up through {replayCheckpoint}.</p>
        </div>
        <div className="replay-controls">
          <Button variant="outline" disabled={liveExhausted} onClick={() => setPlaying(value => !value)}>
            {running ? <><Pause size={15} aria-hidden="true" /> Pause</> : <><Play size={15} aria-hidden="true" /> Play</>}
          </Button>
          <Button variant="outline" disabled={running || liveExhausted} onClick={() => setReplay(stepLive)}>
            <SkipForward size={15} aria-hidden="true" /> Next message
          </Button>
          <Button disabled={!gap} onClick={() => setReplay(requestReplay)}>
            {gap ? 'Recover #' + replay.nextSequence : 'Recover gap'}
          </Button>
          <Button variant="ghost" aria-label="Reset replay" title="Reset replay" size="icon"
            disabled={replay.received === 0 && !running} onClick={() => {
              setPlaying(false)
              setReplay(startReplay())
            }}>
            <RotateCcw size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <dl className="replay-stats">
        <div><dt>Live messages</dt><dd>{replay.received} / {liveTape.length}</dd></div>
        <div><dt>Last applied</dt><dd>{replay.nextSequence === replayStart ? '—' : replay.nextSequence - 1}</dd></div>
        <div><dt>Waiting in buffer</dt><dd>{replay.pending.size}</dd></div>
        <div><dt>Bid depth at 98–100</dt><dd>{depth}</dd></div>
      </dl>
      <p className="replay-message" role="status" data-gap={gap || undefined}>
        {gap ? `Waiting for #${replay.nextSequence}. Buffered sequences are ${[...replay.pending.keys()].sort((a, b) => a - b).join(', ')}.`
          : complete ? `Book recovered through #${replayCheckpoint}. The bid depth at 98–100 is ${depth}.`
          : replay.received ? `Book current through #${replay.nextSequence - 1}. Next expected #${replay.nextSequence}.`
          : 'Play the tape or step one message at a time. Recover missing sequences to release buffered updates.'}
      </p>

      <div className="replay-grid">
        <section className="replay-book" aria-labelledby="book-title">
          <h3 id="book-title">Order book</h3>
          <div className="replay-ladders">
            <Ladder title="Bids" levels={bids} scale={scale} descending />
            <Ladder title="Asks" levels={asks} scale={scale} />
          </div>
        </section>
        <section aria-labelledby="replay-log-title" className="replay-events">
          <h3 id="replay-log-title">Message log</h3>
          <div className="replay-log" tabIndex={0} aria-label="Message log, newest first">
            <table>
              <thead><tr><th scope="col">Seq</th><th scope="col">Update</th><th scope="col">Source</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {replay.log.length ? replay.log.toReversed().map(({ update: [sequence, side, price, quantity], source, disposition }, i) =>
                  <tr key={replay.log.length - i}>
                    <th scope="row">{sequence}</th>
                    <td>{side === 0 ? 'Bid' : 'Ask'} {price} · {quantity === 0 ? 'Remove' : quantity}</td>
                    <td>{source}</td>
                    <td data-state={disposition}>{disposition}</td>
                  </tr>) : <tr><td colSpan={4} className="replay-empty">No messages received</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </section>
    <p className="replay-footnote">The synthetic tape sends absolute quantities. A zero quantity removes a price level. The book stays at its last applied sequence while a gap is open.</p>
    {debuggingAvailable && <section className="path-module path-capstone" aria-labelledby="capstone-follow-up">
      <div>
        <h2 id="capstone-follow-up">The Bid That Came Back</h2>
        <p>Use an incident trace to find out why a price level reappeared after recovery.</p>
      </div>
      <Button asChild><Link href={recoveryPlaylist ? recoveryPathHref(marketDataDebuggingHref) : marketDataDebuggingHref}>
        Open debugging exercise <ArrowRight size={16} aria-hidden="true" />
      </Link></Button>
    </section>}
  </div>
}
