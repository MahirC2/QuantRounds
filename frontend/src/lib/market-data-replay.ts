export const marketDataCapstoneSlug = 'market-data-capstone'
export const marketDataCapstoneHref = '/learn/market-data-capstone'

type Side = 0 | 1
type Update = readonly [sequence: number, side: Side, price: number, quantity: number]
type Source = 'Live' | 'Replay' | 'Buffer'
type Entry = { update: Update; source: Source; disposition: 'Applied' | 'Buffered' | 'Duplicate' }
type Book = readonly [ReadonlyMap<number, number>, ReadonlyMap<number, number>]

export const replayStart = 101
export const replayCheckpoint = 110
export const liveTape = [
  [101, 0, 99, 8],
  [102, 1, 102, 6],
  [104, 0, 100, 12],
  [105, 1, 101, 9],
  [105, 1, 101, 9],
  [106, 0, 99, 0],
  [108, 1, 102, 0],
  [109, 0, 98, 14],
  [110, 1, 103, 4],
] as const satisfies readonly Update[]

const recoveryArchive = new Map<number, Update>([
  [103, [103, 0, 99, 5]],
  [107, [107, 1, 101, 4]],
])

export type ReplayState = {
  received: number
  nextSequence: number
  book: Book
  pending: ReadonlyMap<number, Update>
  log: readonly Entry[]
}

export function startReplay(firstSequence = replayStart): ReplayState {
  return {
    received: 0, nextSequence: firstSequence, book: [new Map(), new Map()], pending: new Map(), log: [],
  }
}

export function receiveUpdate(state: ReplayState, update: Update, source: Source): ReplayState {
  const sequence = update[0]
  if (sequence < state.nextSequence || state.pending.has(sequence)) {
    return { ...state, log: [...state.log, { update, source, disposition: 'Duplicate' }] }
  }
  const pending = new Map(state.pending)
  if (sequence > state.nextSequence) {
    pending.set(sequence, update)
    return { ...state, pending, log: [...state.log, { update, source, disposition: 'Buffered' }] }
  }

  const book = [new Map(state.book[0]), new Map(state.book[1])] as const
  const log = [...state.log]
  let nextSequence = sequence
  let ready: Update | undefined = update
  while (ready) {
    const [, side, price, quantity] = ready
    if (quantity === 0) book[side].delete(price)
    else book[side].set(price, quantity)

    log.push({ update: ready, source, disposition: 'Applied' })
    ready = pending.get(++nextSequence)
    pending.delete(nextSequence)
    source = 'Buffer'
  }
  return { ...state, book, pending, log, nextSequence }
}

export function stepLive(state: ReplayState): ReplayState {
  const update = liveTape[state.received]
  return update ? receiveUpdate({ ...state, received: state.received + 1 }, update, 'Live') : state
}

export function requestReplay(state: ReplayState): ReplayState {
  const update = state.pending.size > 0 ? recoveryArchive.get(state.nextSequence) : undefined
  return update ? receiveUpdate(state, update, 'Replay') : state
}

export function priceBandDepth(levels: ReadonlyMap<number, number>, low: number, high: number) {
  let total = 0
  for (const [price, quantity] of levels) {
    if (price >= low && price <= high) total += quantity
  }
  return total
}
