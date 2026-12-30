import { receiveUpdate, startReplay, type ReplayState } from './market-data-replay'

export const marketDataDebuggingSlug = 'market-data-debugging'
export const marketDataRecoveryDebuggingSlug = 'market-data-recovery-debugging'

type Arrival = readonly [Parameters<typeof receiveUpdate>[1], 'Live' | 'Replay']
type Incident = {
  href: string
  firstSequence: number
  checkpoint: number
  bidPrice: number
  arrivals: readonly Arrival[]
  brief: string
  replayPrompt: string
  regressionPrompt: string
  notesPrompt: string
  diagnosis: string
}

export const debuggingIncidents = {
  [marketDataDebuggingSlug]: {
    href: '/learn/market-data-debugging',
    firstSequence: 101, checkpoint: 106, bidPrice: 99,
    arrivals: [
      [[101, 0, 99, 8], 'Live'],
      [[102, 1, 102, 6], 'Live'],
      [[104, 0, 100, 12], 'Live'],
      [[105, 1, 101, 9], 'Live'],
      [[106, 0, 99, 0], 'Live'],
      [[103, 0, 99, 5], 'Replay'],
      [[103, 0, 99, 5], 'Replay'],
    ],
    brief: 'A feed handler reports depth at a price the exchange removed. Find the first divergence, write a regression case, and patch the C++ handler.',
    replayPrompt: 'Step through the arrivals and compare the two book sizes at bid 99.',
    regressionPrompt: 'Start with the incident trace or enter your own. Remove any arrivals that aren’t needed to reproduce the failure.',
    notesPrompt: 'Record the first divergent arrival, its sequence number, the expected and observed depths, and the rule your patch restores. Name one more case you would check.',
    diagnosis: 'Arrival 7 repeats sequence #103 after the book has applied #106. Bid 99 should stay at zero, but the starter writes the old size of five. The patch discards sequences below the next expected sequence before they can touch the book. Try another trace where the late copy is a removal and the book has since restored the level.',
  },
  [marketDataRecoveryDebuggingSlug]: {
    href: '/learn/market-data-debugging/recovery',
    firstSequence: 201, checkpoint: 206, bidPrice: 99,
    arrivals: [
      [[201, 0, 99, 7], 'Live'],
      [[203, 0, 100, 4], 'Live'],
      [[205, 0, 99, 12], 'Live'],
      [[206, 1, 102, 9], 'Live'],
      [[202, 0, 99, 8], 'Replay'],
      [[204, 1, 101, 3], 'Replay'],
    ],
    brief: 'Two replay replies arrived, but the book still fell behind. Find which updates went missing inside the handler, write a two-gap regression case, and patch the C++ handler.',
    replayPrompt: 'Compare the last applied sequence and the buffered sequences after each arrival. The book should reach checkpoint #206.',
    regressionPrompt: 'Build a trace with two gaps. Include live updates beyond the second gap and replies that fill both gaps. Keep only the arrivals you need.',
    notesPrompt: 'Record the first divergent arrival, which buffered sequences disappear, and how far each handler advances after the second reply. Explain the rule your patch restores and name another case you would check.',
    diagnosis: 'Arrival 5 closes the gap at #202 and drains #203. The starter then drops #205 and #206 while #204 is still missing. When #204 arrives, the starter stops there and returns -1 for checkpoint #206. The corrected handler keeps both buffered updates, reaches #206, and returns 12 at bid 99. Try receiving #204 before #202 as well.',
  },
} satisfies Record<string, Incident>

export type DebuggingSlug = keyof typeof debuggingIncidents
export const marketDataDebuggingHref = debuggingIncidents[marketDataDebuggingSlug].href

export function incidentInput(slug: DebuggingSlug, count?: number) {
  const { firstSequence, checkpoint, bidPrice, arrivals } = debuggingIncidents[slug]
  const deliveries = arrivals.slice(0, count).map(([update]) => JSON.stringify(update))
  return `${firstSequence}, ${checkpoint}, 0, ${bidPrice}, ${bidPrice}, [\n  ${deliveries.join(',\n  ')}\n]`
}

export function replayIncident(slug: DebuggingSlug) {
  const incident = debuggingIncidents[slug]
  const recovery = slug === marketDataRecoveryDebuggingSlug
  let expected = startReplay(incident.firstSequence)
  let observed = startReplay(incident.firstSequence)

  function snapshot(state: ReplayState) {
    return {
      lastApplied: state.nextSequence - 1,
      buffered: [...state.pending.keys()].sort((a, b) => a - b),
      size: state.book[0].get(incident.bidPrice) ?? 0,
    }
  }

  return incident.arrivals.map(([update, source]) => {
    const [sequence, side, price, quantity] = update
    expected = receiveUpdate(expected, update, source)
    if (!recovery && sequence < observed.nextSequence) {
      // The faulty handler writes a stale update directly into the book.
      const book = [new Map(observed.book[0]), new Map(observed.book[1])] as const
      if (quantity === 0) book[side].delete(price)
      else book[side].set(price, quantity)
      observed = { ...observed, book }
    } else {
      const closedGap = sequence === observed.nextSequence && observed.pending.size > 0
      observed = receiveUpdate(observed, update, source)
      // The faulty recovery handler drops future updates even when another gap remains.
      if (recovery && closedGap) observed = { ...observed, pending: new Map() }
    }
    return { update, source, expected: snapshot(expected), observed: snapshot(observed) }
  })
}

export const regressionInputLimit = 4096
const deliveryLimit = 40
const sequenceLimit = 1_000_000_000_000
const priceLimit = 1_000_000_000

function integerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

export function regressionCase(input: string, expectedDepth: string) {
  if (input.length > regressionInputLimit) throw new Error('Keep the replay under 4,096 characters.')
  let args: unknown[]
  try {
    args = JSON.parse('[' + input + ']')
  } catch {
    throw new Error('Use comma-separated numbers and a JSON array of deliveries.')
  }
  if (args.length !== 6) throw new Error('Provide first sequence, checkpoint, side, low price, high price, and deliveries.')
  const [first, checkpoint, side, low, high, deliveries] = args
  if (!integerBetween(first, 1, sequenceLimit) || !integerBetween(checkpoint, first, sequenceLimit)) {
    throw new Error('Use positive sequence numbers and a checkpoint at or after the first sequence.')
  }
  if ((side !== 0 && side !== 1) || !integerBetween(low, 1, priceLimit) || !integerBetween(high, low, priceLimit)) {
    throw new Error('Use side 0 for bids or 1 for asks and a valid price band.')
  }
  if (!Array.isArray(deliveries) || deliveries.length > deliveryLimit) throw new Error('Include an array of up to 40 deliveries.')
  const seen = new Map<number, string>()
  for (const row of deliveries) {
    if (!Array.isArray(row) || row.length !== 4 || !integerBetween(row[0], 1, sequenceLimit) ||
      (row[1] !== 0 && row[1] !== 1) || !integerBetween(row[2], 1, priceLimit) || !integerBetween(row[3], 0, sequenceLimit)) {
      throw new Error('Each delivery needs a sequence, side (0 or 1), price, and nonnegative quantity within the exercise limits.')
    }
    const update = row.join(',')
    const previous = seen.get(row[0])
    if (previous !== undefined && previous !== update) throw new Error('Copies of the same sequence must carry identical data.')
    seen.set(row[0], update)
  }
  const depth = expectedDepth.trim()
  if (!/^(?:-1|\d+)$/.test(depth) || !integerBetween(Number(depth), -1, deliveryLimit * sequenceLimit)) {
    throw new Error('Enter a nonnegative integer depth, or -1 for an unrecovered gap.')
  }

  // Build the C++ call from checked integers only. Raw input never reaches the compiler.
  const normalized = args.map(arg => JSON.stringify(arg)).join(', ')
  return { input: normalized, expected: String(Number(depth)), expression: `replayDepth(${normalized.replaceAll('[', '{').replaceAll(']', '}')})` }
}
