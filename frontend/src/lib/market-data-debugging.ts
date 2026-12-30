import { receiveUpdate, startReplay } from './market-data-replay'

export const marketDataDebuggingSlug = 'market-data-debugging'
export const marketDataDebuggingHref = '/learn/market-data-debugging'

const incident = [
  [[101, 0, 99, 8], 'Live'],
  [[102, 1, 102, 6], 'Live'],
  [[104, 0, 100, 12], 'Live'],
  [[105, 1, 101, 9], 'Live'],
  [[106, 0, 99, 0], 'Live'],
  [[103, 0, 99, 5], 'Replay'],
  [[103, 0, 99, 5], 'Replay'],
] as const satisfies ReadonlyArray<readonly [Parameters<typeof receiveUpdate>[1], 'Live' | 'Replay']>

export const incidentInput = '101, 106, 0, 99, 99, [\n  ' +
  incident.map(([update]) => JSON.stringify(update)).join(',\n  ') + '\n]'

export function replayIncident() {
  let expected = startReplay()
  let observed = startReplay()
  return incident.map(([update, source]) => {
    const [sequence, side, price, quantity] = update
    expected = receiveUpdate(expected, update, source)
    if (sequence < observed.nextSequence) {
      // The faulty handler writes a stale update directly into the book.
      const book = [new Map(observed.book[0]), new Map(observed.book[1])] as const
      if (quantity === 0) book[side].delete(price)
      else book[side].set(price, quantity)
      observed = { ...observed, book }
    } else {
      observed = receiveUpdate(observed, update, source)
    }
    return {
      update, source, lastApplied: observed.nextSequence - 1,
      expectedSize: expected.book[0].get(99) ?? 0, observedSize: observed.book[0].get(99) ?? 0,
    }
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
