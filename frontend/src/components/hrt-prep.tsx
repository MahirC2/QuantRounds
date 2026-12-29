'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, ChevronDown } from 'lucide-react'
import { hrtInterviewSource, hrtPrepId, type HrtSectionId, type hrtPrepSections } from '@/lib/hrt-prep'
import { pathHref, pathProgress } from '@/lib/learning-path'
import { useAccountProgress, useProgress } from '@/lib/storage'
import { PracticeJumpLinks, PracticeModule, PracticeProgress } from './learning-path'

const buggyWrite = `void onWrite(int capacity, int& unread, int& overruns) {
    if (unread == capacity) {
        ++overruns;
    }
    ++unread;
}`

const drills = {
  coding: <>
    <h3>Explain the invariant before you code</h3>
    <p>In Market Data Gap, describe what you know about every pair you have already visited. Write one test where the first two messages expose the gap and another where the stream has no gap.</p>
    <p className="path-example">After you get an accepted result, explain why a single scan is enough. Then revisit the approach for a live stream whose length you don’t know yet.</p>
  </>,
  debugging: <>
    <h3>Find the first broken state</h3>
    <p>A full ring buffer overwrites its oldest unread entry. Start with capacity two and an empty buffer. Trace four writes using this counter update. When does the state first become invalid?</p>
    <pre className="path-code"><code>{buggyWrite}</code></pre>
    <details className="path-drill-review">
      <summary>Review the trace <ChevronDown size={16} aria-hidden="true" /></summary>
      <p>The third write moves <code>unread</code> from two to three, beyond capacity. The fourth write then misses the overrun because the equality check fails. A full write should increment <code>overruns</code> and leave <code>unread</code> at capacity. After four writes, both counters should be two.</p>
    </details>
  </>,
  'technical-design': <>
    <h3>Recover a gap in a live feed</h3>
    <p>You have applied sequence 102 when updates 104 and 105 arrive. Update 103 is missing. Design a receiver that can request replay, cap buffered updates, and handle replay arriving after a newer snapshot.</p>
    <details className="path-drill-review">
      <summary>Review the design tradeoffs <ChevronDown size={16} aria-hidden="true" /></summary>
      <ul>
        <li>Apply updates in sequence order. Buffer 104 and 105 and request 103. Ignore duplicates at or below the last applied sequence.</li>
        <li>Give the buffer a size and time limit. If either limit is reached, mark the published book stale and request a snapshot.</li>
        <li>Install a snapshot with its sequence number, discard updates it already covers, and apply any contiguous buffered updates. Check for a remaining gap before publishing the book as current.</li>
      </ul>
    </details>
  </>,
} satisfies Record<HrtSectionId, React.ReactNode>

export function HrtPrepGuide({ sections }: { sections: ReturnType<typeof hrtPrepSections> }) {
  const { ready, error } = useAccountProgress()
  const progress = useProgress(sections.flatMap(section => section.problems))

  return <div className="wrap learning-path">
    <Link href={pathHref} className="path-related path-back">
      <ArrowLeft size={15} aria-hidden="true" /> Quant Developer Path
    </Link>
    <section className="path-hero" aria-labelledby="hrt-prep-title">
      <div>
        <h1 id="hrt-prep-title">HRT software engineering prep</h1>
        <p>Hudson River Trading describes coding, debugging, and technical design in its engineering interviews. The mix varies by role. Use this independent guide to practice those skills with original QuantRounds exercises.</p>
        <a href={hrtInterviewSource} className="path-related">
          HRT’s public interview guide <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <PracticeProgress summary={pathProgress(sections, progress.solved)} ready={ready} error={error}
        sequence={hrtPrepId} completion="Coding practice complete" />
    </section>
    <PracticeJumpLinks modules={sections} label="Interview practice topics" />
    {sections.map(section => <PracticeModule key={section.id} {...section} sequence={hrtPrepId}
      progress={ready && !error ? progress : undefined}>
      {drills[section.id]}
    </PracticeModule>)}
  </div>
}
