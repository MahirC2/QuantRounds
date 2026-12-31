"""Deterministic C++ exercises on quote, fill and exchange event streams.

Each problem combines a market rule with a statistic. Fixture answers use small
Python oracles independently of the C++ algorithms shown in the editor.
"""

from collections import Counter
from dataclasses import dataclass
from itertools import groupby
import json
import re
from textwrap import indent
from typing import Callable


@dataclass(frozen=True)
class Signal:
    name: str
    topic: str
    fields: str
    rule: str
    strategy: str
    cpp: str
    oracle: Callable
    level: str = 'Easy'
    time: str = 'O(n)'
    prepare: str = ''


@dataclass(frozen=True)
class Statistic:
    title: str
    request: str
    hint: str
    explanation: str
    cpp: str
    oracle: Callable
    level: str = 'Easy'
    parameter: str = ''
    time: str = 'O(n)'


# Each tape has a shape that is useful in edge-case tests. Include a flat
# market, strictly ordered moves, duplicate timestamps, gaps and reversals.
TAPES = (
    [4, -2, 3, 0, 5, -4, 3],
    [],
    [0],
    [2, 2, 2, 2, 2],
    [-5, -3, -2, 1, 3, 5],
    [5, 2, 1, 0, -1, -5],
    [-1, 3, -1, 3, -2, 3, -1, 3, -3],
    [4, 0, 0, -4, 4, 2, 2, 2, -2, 0, 3],
    [1, -1],
    [-5, -5, 5, 1, 5, -5, 3, 2, -4, -5, 0, 1, -1, -1, -3, 5],
    [2, -5, -4, 4, -4, 5, -5, 1, 5, -4, 1, 2, 3],
    [2, 0, 1, -4, -4, 4, -1, -1, 2, 0, -5, -3, 1, 5, -3, 0, 1, 5],
)

# Every vector in a problem contains one entry per event. Integer prices
# avoid differences between floating-point tick rounding conventions.
DOMAINS = {
    'bid': '1 to 999,900 ticks',
    'ask': 'the corresponding bid to 1,000,000 ticks',
    'price': '1 to 1,000,000 ticks',
    'benchmark': '1 to 1,000,000 ticks',
    'limit': '1 to 1,000,000 ticks',
    'bidSize': '0 to 10,000 shares',
    'askSize': '0 to 10,000 shares',
    'size': '1 to 10,000 shares',
    'queue': '0 to 10,000 shares',
    'capacity': '0 to 10,000 shares',
    'demand': '0 to 10,000 shares',
    'supply': '0 to 10,000 shares',
    'volume': '0 to 10,000 shares',
    'change': '−10,000 to 10,000 shares',
    'venue': '0 to 999',
    'order': '1 to 100,000',
    'delay': '0 to 1,000,000 microseconds',
    'sequence': '1 to 1,000,000,000',
}


def tape(number, scenario):
    path = TAPES[number]
    if number >= 7:
        # Shift private paths by scenario so neighboring tasks get fresh events.
        split = (scenario * 7 + number) % len(path)
        path = path[split:] + path[:split]
        if scenario % 2:
            path = [-x for x in path]
    rows = []
    large = number == 10
    tick = 70_000 if large else 1
    lot = {6: 27, 7: 99, 9: 38, 10: 899}.get(number, 1)
    clock = 900_000_000 if large else 0
    for i, move in enumerate(path):
        # Deterministic cross-series offsets give separate price and size paths.
        other = path[(i + 2) % len(path)]
        previous = path[i - 1]
        size = (move + 6) * lot
        spread = abs(previous - other) % 5
        bid = (7 + move) * tick + (previous % 3 - 1) * max(tick // 2, 1)
        clock += abs(move + previous) * (100 if large else 1)
        rows.append(dict(
            price=(8 + move) * tick,
            bid=bid, ask=bid + spread * max(tick // 4, 1),
            benchmark=(8 + other) * tick,
            limit=(8 + previous) * tick,
            size=size, side=1 if other >= 0 else -1,
            bidSize=(move + 5) * lot, askSize=(other + 5) * lot,
            queue=(5 + previous) * lot, capacity=(5 + other) * lot,
            change=move * lot, volume=(5 + other) * lot,
            demand=(5 + move) * lot, supply=(5 + other) * lot,
            venue=abs(previous) % 3, order=1 + abs(other) % 4,
            time=clock, delay=(5 + other) * (100 if large else 1),
            sequence=20 + 2 * i + move,
        ))
    return rows


BOOK = 'Order Books'
DATA = 'Market Data'
TRADING = 'Trading Systems'
EXECUTION = 'Execution'
SERIES = 'Time Series'


def point(name, topic, fields, rule, strategy, expression, oracle):
    return Signal(name, topic, fields, rule, strategy,
                  f'samples.push_back({expression});',
                  lambda rows: [oracle(row) for row in rows])


def snapshots():
    yield point('Displayed Imbalance', BOOK, 'bidSize askSize',
                'At each snapshot, subtract displayed ask size from displayed bid size. Positive values mean the bid is deeper.',
                'Subtract quantities in the stated order to retain the direction of the imbalance.',
                'bidSize[i] - askSize[i]', lambda r: r['bidSize'] - r['askSize'])
    yield point('Midpoint Slippage', EXECUTION, 'bid ask price side',
                'Each fill has a contemporaneous quote. Measure adverse slippage in half-ticks. A buy pays the fill price minus the midpoint, while a sell receives the midpoint minus the fill price. Multiply by two to express either difference in half-ticks. A price improvement gives a negative value.',
                'Double the fill price before subtracting bid and ask. Multiplying by side handles both directions.',
                'side[i] * (2LL * price[i] - bid[i] - ask[i])',
                lambda r: r['side'] * (2 * r['price'] - r['bid'] - r['ask']))
    yield point('Auction Volume', TRADING, 'demand supply',
                'Each pair gives total shares willing to buy and sell at a candidate auction price. The sample is the number of shares that could match there. Evaluate each hypothetical auction separately.',
                'The shorter side limits executable volume at each price.',
                'std::min(demand[i], supply[i])', lambda r: min(r['demand'], r['supply']))
    yield point('Queue Allocation', BOOK, 'queue volume size',
                'Each trial puts a new order of size[i] shares behind queue[i] earlier shares. Opposing volume[i] shares execute in FIFO order. Record the shares filled on the new order in that trial.',
                'Remove earlier shares from the incoming volume and clamp the remaining quantity to the order size.',
                'std::min(size[i], std::max(0, volume[i] - queue[i]))',
                lambda r: max(0, min(r['size'], r['volume'] - r['queue'])))
    yield point('Limit Order Headroom', EXECUTION, 'price limit side',
                'A proposed buy can execute at or below its limit, and a proposed sell can execute at or above its limit. Measure how many ticks the price can move against the order before reaching the limit. Use a negative distance when the proposal already violates its limit.',
                'Compute the limit minus price for buys and reverse the subtraction for sells.',
                'side[i] * (limit[i] - price[i])',
                lambda r: (r['limit'] - r['price']) if r['side'] == 1 else (r['price'] - r['limit']))
    yield point('Fill Shortfall', EXECUTION, 'price benchmark size side',
                'For each completed order, compute implementation shortfall in share-ticks. Multiply shares by the fill price minus benchmark for a buy and by benchmark minus fill price for a sell. Favorable fills have negative shortfall.',
                'Use a signed 64-bit product to combine price, side and quantity.',
                '1LL * side[i] * size[i] * (price[i] - benchmark[i])',
                lambda r: r['side'] * r['size'] * (r['price'] - r['benchmark']))
    yield point('Odd Lot Residue', EXECUTION, 'size',
                'A router divides each order into as many full 100-share lots as possible. Record the number of shares left for the odd-lot route on each order.',
                'Only the remainder after removing whole lots contributes.',
                'size[i] % 100', lambda r: r['size'] % 100)
    yield point('Quote Dislocation', DATA, 'bid ask benchmark',
                'At each quote, measure the distance in ticks from the external benchmark to the closed interval from bid to ask. A benchmark inside the interval or on its boundary has distance zero.',
                'The dislocation is the larger of the lower and upper boundary violations, floored at zero.',
                'std::max(0, std::max(bid[i] - benchmark[i], benchmark[i] - ask[i]))',
                lambda r: abs(r['benchmark'] - min(max(r['benchmark'], r['bid']), r['ask'])))
    yield point('Depth Notional', BOOK, 'bid ask bidSize askSize',
                'For each snapshot, value the bid queue at the bid and the ask queue at the ask. Record the signed difference in share-ticks, bid notional minus ask notional.',
                'Promote both price-by-size products to 64 bits before subtraction.',
                '1LL * bid[i] * bidSize[i] - 1LL * ask[i] * askSize[i]',
                lambda r: r['bid'] * r['bidSize'] - r['ask'] * r['askSize'])
    yield point('Inventory After Routing', TRADING, 'size volume capacity',
                'Each independent trial begins with size[i] shares to sell. The router may sell at most capacity[i] shares and can access only volume[i] shares. Record the unfilled balance after selling as much as possible.',
                'Limit execution by all three quantities before computing the remainder.',
                'size[i] - std::min(size[i], std::min(volume[i], capacity[i]))',
                lambda r: max(0, r['size'] - min(r['volume'], r['capacity'])))
    yield point('Pro Rata Fills', BOOK, 'queue size volume',
                'Each trial has an order for size[i] shares and other orders totaling queue[i] shares at the same price. Share incoming volume in proportion to displayed quantity, round your allocation down to whole shares, and cap it at your order size. Record your allocation before any redistribution.',
                'Multiply before dividing. The order size is positive so total displayed size cannot vanish.',
                'std::min(1LL * size[i], 1LL * volume[i] * size[i] / (queue[i] + size[i]))',
                lambda r: min(r['size'], r['size'] * r['volume'] // (r['size'] + r['queue'])))
    yield point('Trade Pressure', DATA, 'bid ask price size',
                'Infer trade direction by comparing the execution price with the quoted midpoint. Record the fill size as positive above the midpoint, negative below it, and zero exactly at the midpoint.',
                'Compare doubled execution price with bid plus ask so a midpoint between ticks retains its meaning.',
                '2 * price[i] > bid[i] + ask[i] ? size[i] :\n'
                '                  2 * price[i] < bid[i] + ask[i] ? -size[i] : 0',
                lambda r: (1 if 2 * r['price'] > r['bid'] + r['ask'] else
                           -1 if 2 * r['price'] < r['bid'] + r['ask'] else 0) * r['size'])
    yield point('Microprice Premium', DATA, 'bid ask bidSize askSize',
                'Weight the ask by bid size and the bid by ask size to get the microprice. Record its premium over the bid, rounded down to whole ticks. If both queues are empty, record zero.',
                'The premium equals the spread times bid size divided by total size. Handle the empty book before dividing.',
                'bidSize[i] + askSize[i] == 0 ? 0 :\n'
                '                  1LL * (ask[i] - bid[i]) * bidSize[i] / (bidSize[i] + askSize[i])',
                lambda r: ((r['ask'] * r['bidSize'] + r['bid'] * r['askSize']) //
                           (r['bidSize'] + r['askSize']) - r['bid']) if r['bidSize'] + r['askSize'] else 0)
    yield point('Lit Participation', EXECUTION, 'size volume',
                'At each interval your executions contribute size[i] shares and all other participants trade volume[i] shares. Measure your share of combined volume in basis points, rounded down. There are 10,000 basis points in the whole market.',
                'Use your own volume in both numerator and denominator and multiply by 10,000 before integer division.',
                '10000LL * size[i] / (size[i] + volume[i])',
                lambda r: 10000 * r['size'] // (r['size'] + r['volume']))


def history(name, topic, fields, rule, strategy, prepare, step, value, level='Medium', time='O(n)'):
    """Evaluate each observation from scratch as a check on incremental C++ state."""
    def oracle(rows):
        return [value(rows[:end]) for end in range(1, len(rows) + 1)]
    return Signal(name, topic, fields, rule, strategy, step, oracle, level, time, prepare)


def queue_balance(rows):
    # A cancellation cannot consume shares added in a future update.
    return max(sum(r['change'] for r in rows[i:]) for i in range(len(rows) + 1))


def serial_delay(rows):
    return max(r['time'] + sum(job['delay'] for job in rows[i:])
               for i, r in enumerate(rows)) - rows[-1]['time']


def path_signals():
    yield history('Last Trade Move', SERIES, 'price',
                  'Measure each fill price minus the preceding fill price, in ticks. Record zero for the first fill.',
                  'Keep the first entry in the series as a zero so event indices stay aligned.',
                  '', 'samples.push_back(i == 0 ? 0 : price[i] - price[i - 1]);',
                  lambda p: p[-1]['price'] - p[-2]['price'] if len(p) > 1 else 0, 'Easy')
    yield history('Spread Shock', DATA, 'bid ask',
                  'A quote has width ask minus bid. At each event record the change in width from the preceding quote. Use zero at the first event. A narrowing spread produces a negative shock.',
                  'Compute width at both consecutive events before subtracting.',
                  'int lastWidth = 0;',
                  '''const int width = ask[i] - bid[i];
samples.push_back(i == 0 ? 0 : width - lastWidth);
lastWidth = width;''',
                  lambda p: (p[-1]['ask'] - p[-1]['bid']) - (p[-2]['ask'] - p[-2]['bid']) if len(p) > 1 else 0)
    yield history('Trade Inventory', TRADING, 'side size',
                  'A dealer starts flat. A buy adds size[i] shares and a sell removes that many. Record the resulting signed inventory after each fill. Short positions are allowed.',
                  'Carry a 64-bit signed balance across trades and sample after applying each fill.',
                  'long long inventory = 0;',
                  '''inventory += side[i] * size[i];
samples.push_back(inventory);''',
                  lambda p: sum(r['size'] * r['side'] for r in p), 'Easy')
    yield history('Resting Orders', BOOK, 'change',
                  'A price level starts empty. Positive changes add shares and negative changes cancel shares. A cancellation in excess of resting quantity removes only what is available. Record the queue size after each update.',
                  'Clamp the running balance at zero on each step. Clamping only after all updates would create fictitious cancellation debt.',
                  'long long depth = 0;',
                  '''depth = std::max(0LL, depth + change[i]);
samples.push_back(depth);''', queue_balance)
    yield history('VWAP Deviation', EXECUTION, 'price size',
                  'For each fill, compute the cumulative volume-weighted average price including that fill and round it down to a whole tick. Record the current fill price minus this rounded average.',
                  'Track running share count and share-ticks in 64-bit integers. Apply integer division to the cumulative totals before subtracting.',
                  '''long long shares = 0;
long long notional = 0;''',
                  '''shares += size[i];
notional += 1LL * price[i] * size[i];
samples.push_back(price[i] - notional / shares);''',
                  lambda p: p[-1]['price'] - sum(r['price'] * r['size'] for r in p) // sum(r['size'] for r in p))
    yield history('Three-Trade Range', SERIES, 'price',
                  'After each trade, record the highest minus lowest trade price among the latest three trades, including the current one. Use all trades seen so far before three are available.',
                  'Search at most three values per event and include both endpoints of the trailing window.',
                  '',
                  '''const int start = std::max(0, i - 2);
const auto bounds = std::minmax_element(price.begin() + start, price.begin() + i + 1);
samples.push_back(*bounds.second - *bounds.first);''',
                  lambda p: max(r['price'] for r in p[-3:]) - min(r['price'] for r in p[-3:]), 'Easy')
    yield history('Quote Interarrival Time', DATA, 'time',
                  'Record the elapsed microseconds from the previous quote update. Use zero for the first update. Distinct events can share a timestamp.',
                  'Subtract neighboring timestamps in arrival order, retaining simultaneous observations.',
                  '', 'samples.push_back(i == 0 ? 0 : time[i] - time[i - 1]);',
                  lambda p: p[-1]['time'] - p[-2]['time'] if len(p) > 1 else 0, 'Easy')
    yield history('Sequence Gaps', DATA, 'sequence',
                  'A receiver initializes its high-water mark from the first packet. Record zero for that arrival. On each subsequent packet, count the sequence numbers strictly between the prior high-water mark and a new maximum, or zero if the maximum does not advance. Late packets never lower the mark.',
                  'The gap is the forward jump minus one, floored at zero. Update the highest sequence only after calculating the gap.',
                  'int highest = 0;',
                  '''samples.push_back(i == 0 ? 0 : std::max(0, sequence[i] - highest - 1));
highest = std::max(highest, sequence[i]);''',
                  lambda p: max(0, p[-1]['sequence'] - max(r['sequence'] for r in p[:-1]) - 1) if len(p) > 1 else 0)
    yield history('Distance from High', SERIES, 'price',
                  'At each event, record the decline in ticks from the highest price seen so far to the current trade price. Set the decline to zero whenever the current trade ties or exceeds that high.',
                  'Update the highest price including the current fill before measuring the decline.',
                  'int high = 0;',
                  '''high = std::max(high, price[i]);
samples.push_back(high - price[i]);''',
                  lambda p: max(r['price'] for r in p) - p[-1]['price'], 'Easy')
    yield history('Queue Workload', DATA, 'time delay',
                  'An initially idle gateway processes one message at a time in arrival order. Message i arrives at time[i] and takes delay[i] microseconds to process. It may start as soon as both the gateway and the message are available. Record each message’s completion time minus arrival time.',
                  'Start each job at the later of its own timestamp and the preceding completion time, then add service time.',
                  'long long available = 0;',
                  '''available = std::max(available, 1LL * time[i]) + delay[i];
samples.push_back(available - time[i]);''', serial_delay)
    yield history('Aggressor Streak Volume', EXECUTION, 'side size',
                  'At each trade, measure total shares executed in the current uninterrupted run of trades with the same aggressor side. Include the current trade and report a positive quantity for either side.',
                  'Reset the accumulated quantity on every side change before adding the new execution.',
                  'long long volume = 0;',
                  '''if (i && side[i] != side[i - 1]) volume = 0;
volume += size[i];
samples.push_back(volume);''',
                  lambda p: sum(r['size'] for r in next(groupby(reversed(p), key=lambda r: r['side']))[1]))
    yield history('Execution Markout', EXECUTION, 'price side size',
                  'At each trade after the first, mark the immediately preceding trade to the new price. Multiply the price change by the preceding size and preceding side. A buy benefits from a rise and a sell benefits from a fall. Use zero for the first observation.',
                  'Lag the quantity and sign by one event, then multiply by the current price move using 64-bit arithmetic.',
                  '',
                  '''const long long move = i == 0 ? 0 : price[i] - price[i - 1];
samples.push_back(i == 0 ? 0 : move * size[i - 1] * side[i - 1]);''',
                  lambda p: (p[-1]['price'] - p[-2]['price']) * p[-2]['size'] * p[-2]['side'] if len(p) > 1 else 0)
    yield history('Expiry Window Volume', DATA, 'time size',
                  'Each trade remains active through age 10 microseconds, inclusive. Record the total number of shares still active immediately after each arrival. Only trades already processed count, even among equal timestamps.',
                  'Advance the left boundary past expired trades. Each trade enters once and expires at most once.',
                  '''int oldest = 0;
long long active = 0;''',
                  '''active += size[i];
while (time[i] - time[oldest] > 10) {
    active -= size[oldest++];
}
samples.push_back(active);''',
                  lambda p: sum(r['size'] for r in p if p[-1]['time'] - r['time'] <= 10))
    yield history('Route Backlog', TRADING, 'demand capacity',
                  'New orders add demand[i] shares to a route, then capacity[i] shares of service become available immediately. Serve as many waiting shares as possible. Unused capacity expires and waiting orders carry forward. Start empty and record the remaining backlog after service at every step.',
                  'Apply demand before service at the same step, clipping the balance at zero.',
                  'long long pending = 0;',
                  '''pending = std::max(0LL, pending + demand[i] - capacity[i]);
samples.push_back(pending);''',
                  lambda p: max(sum(r['demand'] - r['capacity'] for r in p[start:]) for start in range(len(p) + 1)))


def latest(rows, key):
    return {row[key]: row for row in rows}.values()


def consolidated_exposure(rows):
    totals = Counter()
    for row in rows:
        totals[row['venue']] += row['change']
    return sum(abs(value) for value in totals.values())


def venue_move(rows, field):
    previous = [r for r in rows[:-1] if r['venue'] == rows[-1]['venue']]
    return rows[-1][field] - previous[-1][field] if previous else 0


def keyed_signals():
    yield history('Local Tick Move', DATA, 'venue price',
                  'Each venue has an independent price feed. Record the new price minus the previous price from that venue, or zero on the venue’s first observation.',
                  'A positive price distinguishes an initialized venue from one with no history.',
                  'std::vector<int> last(1000);',
                  '''int& previous = last[venue[i]];
samples.push_back(previous == 0 ? 0 : price[i] - previous);
previous = price[i];''',
                  lambda p: venue_move(p, 'price'))
    yield history('Order Amendments', BOOK, 'order size',
                  'Each message replaces an order’s entire resting quantity with size[i]. Record the signed change in that order’s quantity. An unseen ID previously rested for zero shares.',
                  'Store the latest quantity by order ID. Even a size reduction replaces the stored value.',
                  'std::map<int, int> resting;',
                  '''int& previous = resting[order[i]];
samples.push_back(size[i] - previous);
previous = size[i];''',
                  lambda p: p[-1]['size'] - next((r['size'] for r in reversed(p[:-1])
                                                  if r['order'] == p[-1]['order']), 0), time='O(n log n)')
    yield history('Active Price Levels', BOOK, 'order price',
                  'Each event moves an existing order ID to a new price or introduces it if unseen. All other orders retain their prices. Record how many distinct price levels have at least one order after each event.',
                  'Track both the price per order and number of orders per price. Delete empty levels on replacement.',
                  '''std::map<int, int> priceByOrder, ordersAtPrice;''',
                  '''int& old = priceByOrder[order[i]];
if (old != 0 && --ordersAtPrice[old] == 0) ordersAtPrice.erase(old);
old = price[i];
++ordersAtPrice[old];
samples.push_back(ordersAtPrice.size());''',
                  lambda p: len({r['price'] for r in latest(p, 'order')}), 'Hard', 'O(n log n)')
    yield history('Inside Bid Size', BOOK, 'venue bid bidSize',
                  'Updates replace all bid information for one venue. A size of zero withdraws its bid. After each update, record the total displayed size across all venues tied at the highest active bid, or zero when no venue quotes.',
                  'Aggregate size by price in a sorted map. A replacement must remove only the previous contribution from that venue.',
                  '''std::vector<int> lastBid(1000), lastSize(1000);
std::map<int, long long> depth;''',
                  '''const int id = venue[i];
if (lastSize[id] && (depth[lastBid[id]] -= lastSize[id]) == 0) {
    depth.erase(lastBid[id]);
}
lastBid[id] = bid[i];
lastSize[id] = bidSize[i];
if (bidSize[i]) depth[bid[i]] += bidSize[i];
samples.push_back(depth.empty() ? 0 : depth.rbegin()->second);''',
                  lambda p: sum(r['bidSize'] for r in latest(p, 'venue')
                                if r['bid'] == max((v['bid'] for v in latest(p, 'venue') if v['bidSize']), default=0)),
                  'Hard', 'O(n log n)')
    yield history('Consolidated Spread', DATA, 'venue bid ask',
                  'Each quote replaces a venue’s entire previous quote. Keep only venues seen so far. Record the lowest current ask across venues minus the highest current bid across venues. A crossed consolidated book has negative spread.',
                  'Use separate multisets for bids and asks. Erase just one copy of the old venue quote so ties survive replacement.',
                  '''std::vector<int> lastBid(1000), lastAsk(1000);
std::multiset<int> bids, asks;''',
                  '''const int id = venue[i];
if (lastBid[id] != 0) {
    bids.erase(bids.find(lastBid[id]));
    asks.erase(asks.find(lastAsk[id]));
}
bids.insert(lastBid[id] = bid[i]);
asks.insert(lastAsk[id] = ask[i]);
samples.push_back(*asks.begin() - *bids.rbegin());''',
                  lambda p: min(r['ask'] for r in latest(p, 'venue')) - max(r['bid'] for r in latest(p, 'venue')),
                  'Hard', 'O(n log n)')
    yield history('Open Order Volume', BOOK, 'order demand',
                  'Each order ID begins with zero resting shares. A new message sets that ID’s quantity to demand[i], including zero for a withdrawal. Record the combined resting volume after every replacement.',
                  'Maintain a running total by subtracting the replaced quantity and adding the new one.',
                  '''std::map<int, int> live;
long long total = 0;''',
                  '''int& current = live[order[i]];
total += demand[i] - current;
current = demand[i];
samples.push_back(total);''',
                  lambda p: sum(r['demand'] for r in latest(p, 'order')), time='O(n log n)')
    yield history('Price Improvement', EXECUTION, 'venue price side',
                  'Use the most recent execution price on the same venue as a benchmark. A new buy improves by the previous price minus the new price, and a new sell by the opposite amount. Record negative values for worse executions and zero if no benchmark exists.',
                  'Use the current side to sign the distance to the previous venue price. Refresh that price for both buys and sells.',
                  'std::vector<int> last(1000);',
                  '''int& previous = last[venue[i]];
samples.push_back(previous == 0 ? 0 : side[i] * (previous - price[i]));
previous = price[i];''',
                  lambda p: -p[-1]['side'] * venue_move(p, 'price'))
    yield history('Venue Silence', DATA, 'venue time',
                  'Record elapsed microseconds since the previous message from the current venue, or zero for the first message from that venue. Equal timestamps are allowed.',
                  'Use a sentinel distinct from the valid timestamp zero and update only the current venue’s clock.',
                  'std::vector<int> last(1000, -1);',
                  '''int& previous = last[venue[i]];
samples.push_back(previous < 0 ? 0 : time[i] - previous);
previous = time[i];''', lambda p: venue_move(p, 'time'))
    yield history('Gross Venue Exposure', TRADING, 'venue change',
                  'At each venue, start with zero shares and apply signed share changes. After each event, record the sum of absolute positions across venues. Positive and negative positions at different venues do not offset.',
                  'Only one venue changes per event. Remove its old absolute contribution before adding the new one.',
                  '''std::vector<long long> position(1000);
long long gross = 0;''',
                  '''long long& local = position[venue[i]];
gross -= std::abs(local);
local += change[i];
gross += std::abs(local);
samples.push_back(gross);''',
                  consolidated_exposure)
    yield history('Venue Fill Average', EXECUTION, 'venue price size',
                  'After each fill record the volume-weighted average price of all fills on that venue so far, rounded down to whole ticks. Include the current fill.',
                  'Keep separate cumulative notional and executed volume for each venue. Use 64-bit integers for both.',
                  'std::vector<long long> quantity(1000), notional(1000);',
                  '''const int id = venue[i];
quantity[id] += size[i];
notional[id] += 1LL * size[i] * price[i];
samples.push_back(notional[id] / quantity[id]);''',
                  lambda p: sum(r['price'] * r['size'] for r in p if r['venue'] == p[-1]['venue']) //
                  sum(r['size'] for r in p if r['venue'] == p[-1]['venue']))
    yield history('Oldest Quote Age', DATA, 'venue time',
                  'Each event refreshes one venue’s quote. After the refresh, record the age in microseconds of the oldest current quote among venues that have reported at least once.',
                  'Maintain one refresh time per known venue and a multiset of all current refresh times. The minimum is the oldest.',
                  '''std::vector<int> last(1000, -1);
std::multiset<int> active;''',
                  '''int& previous = last[venue[i]];
if (previous >= 0) active.erase(active.find(previous));
previous = time[i];
active.insert(previous);
samples.push_back(time[i] - *active.begin());''',
                  lambda p: p[-1]['time'] - min(r['time'] for r in latest(p, 'venue')), 'Hard', 'O(n log n)')
    yield history('Price Level Turnover', BOOK, 'price size',
                  'Each trade adds shares to the cumulative volume executed at its own price level. Record the cumulative volume at that price including the current trade. Never reset volumes when the market moves away.',
                  'A map keyed by price retains totals across nonadjacent visits to a level.',
                  'std::map<int, long long> traded;',
                  '''traded[price[i]] += size[i];
samples.push_back(traded[price[i]]);''',
                  lambda p: sum(r['size'] for r in p if r['price'] == p[-1]['price']), time='O(n log n)')
    yield history('Market Leader Gap', DATA, 'venue price',
                  'Keep the most recent trade price per active venue. After each update record the difference between the highest and second-highest prices among those venues. Ties at the top give zero. Record zero if only one venue has reported.',
                  'Retain duplicates in a multiset. The largest two entries represent distinct venues even when their prices match.',
                  '''std::vector<int> last(1000);
std::multiset<int> prices;''',
                  '''int& previous = last[venue[i]];
if (previous) prices.erase(prices.find(previous));
previous = price[i];
prices.insert(previous);
auto leader = prices.rbegin();
const int best = *leader;
samples.push_back(prices.size() == 1 ? 0 : best - *++leader);''',
                  lambda p: (lambda a: a[0] - a[1] if len(a) > 1 else 0)(
                      sorted((r['price'] for r in latest(p, 'venue')), reverse=True)),
                  'Hard', 'O(n log n)')
    yield history('Running Median Price', SERIES, 'price',
                  'After every trade, record the lower median price across all trades so far. With an even number of observations, use the smaller of the two middle prices.',
                  'Keep the smaller half in a max-heap and the larger half in a min-heap. The smaller half should hold one extra item for odd lengths.',
                  '''std::priority_queue<int> low;
std::priority_queue<int, std::vector<int>, std::greater<int>> high;''',
                  '''low.push(price[i]);
high.push(low.top());
low.pop();
if (low.size() < high.size()) {
    low.push(high.top());
    high.pop();
}
samples.push_back(low.top());''',
                  lambda p: sorted(r['price'] for r in p)[(len(p) - 1) // 2], 'Hard', 'O(n log n)')


def intervals(values):
    """All nonempty ranges, only used on small example tapes."""
    for i in range(len(values)):
        for end in range(i + 1, len(values) + 1):
            yield values[i:end]


def windows(values, width):
    return (values[i:i + width] for i in range(len(values) - width + 1))


def longest_run(flags):
    return max((sum(group) for flag, group in groupby(flags) if flag), default=0)


def directional_turns(values):
    moves = [b > a for a, b in zip(values, values[1:]) if b != a]
    return sum(a != b for a, b in zip(moves, moves[1:]))


def longest_chain(values):
    # Quadratic dynamic programming is simple enough for the small fixtures.
    lengths = []
    for i, value in enumerate(values):
        lengths.append(1 + max((lengths[j] for j in range(i) if values[j] <= value), default=0))
    return max(lengths, default=0)


def statistics():
    yield Statistic('Peak Absolute {}',
                    'Return the largest absolute value of any observation.',
                    'Either sign can determine the peak. Compare magnitudes.',
                    'After each event the running maximum bounds every magnitude seen so far.',
                    '''long long peak = 0;
for (long long value : samples) {
    peak = std::max(peak, std::abs(value));
}
return peak;''',
                    lambda a: max(map(abs, a), default=0))
    yield Statistic('{} Range',
                    'Return the difference between the greatest and least observations, regardless of their order.',
                    'Track both ends of the range, including negative observations.',
                    'If all observations are equal, both extrema are identical. Otherwise their distance gives the full range.',
                    '''const auto bounds = std::minmax_element(samples.begin(), samples.end());
return *bounds.second - *bounds.first;''',
                    lambda a: max(a) - min(a) if a else 0)
    yield Statistic('First Peak in {}',
                    'Return the one-based event number of the first occurrence of the largest observation.',
                    'Keep the earlier event on tied observations.',
                    'Only a strict improvement can replace the earliest maximum. Convert from array index to event number at the end.',
                    '''int peak = 0;
for (int i = 1; i < n; ++i) {
    if (samples[i] > samples[peak]) peak = i;
}
return peak + 1;''',
                    lambda a: a.index(max(a)) + 1 if a else 0)
    yield Statistic('{} Upper Quartile',
                    'Sort the observations conceptually from smallest to largest. Return the element at one-based rank ceil(3n / 4), including duplicates in the ranking.',
                    'A numerator offset of three implements upward rounding for this nonnegative division.',
                    'Sort once and convert the desired rank to a zero-based index. Each event occupies a separate rank.',
                    '''std::sort(samples.begin(), samples.end());
const int rank = (3 * n + 3) / 4;
return samples[rank - 1];''',
                    lambda a: sorted(a)[(3 * len(a) + 3) // 4 - 1] if a else 0, 'Medium', time='O(n log n)')
    yield Statistic('{} Absolute Variation',
                    'Return the sum of absolute changes between consecutive observations. The first observation has no incoming change.',
                    'Take absolute values after computing each difference.',
                    'Each adjacent pair contributes exactly once. The last observation becomes the baseline for the next comparison.',
                    '''long long total = 0;
for (int i = 1; i < n; ++i) {
    total += std::abs(samples[i] - samples[i - 1]);
}
return total;''',
                    lambda a: sum(abs(a[i] - a[i - 1]) for i in range(1, len(a))))
    yield Statistic('Largest Drop in {}',
                    'Return the largest decrease from one observation to a later one. If the series never falls, return zero.',
                    'Compare each observation with the highest value to its left.',
                    'Any best decrease ending at the current event starts from a previous peak. A running peak considers every possible endpoint in one pass.',
                    '''long long peak = samples.front(), best = 0;
for (long long value : samples) {
    best = std::max(best, peak - value);
    peak = std::max(peak, value);
}
return best;''',
                    lambda a: max((s[0] - s[-1] for s in intervals(a)), default=0), 'Medium')
    yield Statistic('Largest Rise in {}',
                    'Return the largest increase from one observation to a later one. Return zero if there is no increase.',
                    'Only earlier troughs are eligible as starting observations.',
                    'Subtract the lowest preceding observation from each new value. This covers all possible endpoints without storing every pair.',
                    '''long long trough = samples.front(), best = 0;
for (long long value : samples) {
    best = std::max(best, value - trough);
    trough = std::min(trough, value);
}
return best;''',
                    lambda a: max((s[-1] - s[0] for s in intervals(a)), default=0), 'Medium')
    yield Statistic('{} Reversals',
                    'Count how often the direction of movement switches between rising and falling. Ignore flat steps and retain the last nonzero direction across them.',
                    'The first nonzero move establishes a direction. It is not a reversal.',
                    'Compare each nonzero step with the last nonzero step, replacing the stored direction after the comparison.',
                    '''int lastDirection = 0, switches = 0;
for (int i = 1; i < n; ++i) {
    if (samples[i] == samples[i - 1]) continue;
    const int direction = samples[i] > samples[i - 1] ? 1 : -1;
    if (lastDirection && direction != lastDirection) ++switches;
    lastDirection = direction;
}
return switches;''',
                    directional_turns, 'Medium')
    yield Statistic('{} Breach Count',
                    'Count observations strictly greater than the supplied threshold. A tie is within the limit.',
                    'Count events independently, including consecutive breaches.',
                    'Each observation contributes one exactly when it passes the strict comparison.',
                    '''int breaches = 0;
for (long long value : samples) {
    if (value > threshold) ++breaches;
}
return breaches;''',
                    lambda a, t: sum(x > t for x in a), parameter='threshold')
    yield Statistic('Persistent High {}',
                    'Return the length in events of the longest consecutive run of observations at or above threshold. Return zero if none qualify.',
                    'A single value below the threshold ends the current run.',
                    'Track the length of the qualifying suffix and update the best length after every new event. A tie extends the suffix.',
                    '''int run = 0, longest = 0;
for (long long value : samples) {
    run = value >= threshold ? run + 1 : 0;
    longest = std::max(longest, run);
}
return longest;''',
                    lambda a, t: longest_run(x >= t for x in a), parameter='threshold')
    yield Statistic('{} Upcrossings',
                    'Count adjacent transitions from strictly below threshold to at least threshold. The first observation by itself never counts.',
                    'Classify equality on the upper side of the crossing.',
                    'Count only pairs where the earlier event is below the boundary and the later event has reached it.',
                    '''int crossings = 0;
for (int i = 1; i < n; ++i) {
    if (samples[i - 1] < threshold && samples[i] >= threshold) ++crossings;
}
return crossings;''',
                    lambda a, t: sum(x < t <= y for x, y in zip(a, a[1:])), parameter='threshold')
    yield Statistic('Excess {}',
                    'Return the sum of all positive excesses over threshold. Values at or below threshold contribute zero.',
                    'Apply the zero floor to each excess separately.',
                    'Accumulate each observation’s positive part above the threshold. A 64-bit sum handles the aggregate over the full tape.',
                    '''long long total = 0;
for (long long value : samples) {
    total += std::max(0LL, value - threshold);
}
return total;''',
                    lambda a, t: sum(x - t for x in a if x > t), parameter='threshold')
    yield Statistic('{} Deviation Budget',
                    'Return the sum of absolute distances from the supplied target to all observations.',
                    'A shortfall and an excess of the same size incur the same cost.',
                    'An absolute difference gives the individual correction needed to reach the target. Sum those differences in 64 bits.',
                    '''long long cost = 0;
for (long long value : samples) {
    cost += std::abs(value - target);
}
return cost;''',
                    lambda a, t: sum(abs(x - t) for x in a), parameter='target')
    yield Statistic('{} Recovery Debt',
                    'Each observation below threshold starts a separate timer. It runs until the first later observation at or above threshold, or one step past the final event if no such observation arrives. Sum all timer durations in event steps.',
                    'At every event below the boundary, all outstanding timers accrue another step, including a newly opened timer.',
                    'Maintain the number of running timers, resetting it when the threshold is reached. Summing this count after each update gives the total number of timer steps.',
                    '''long long active = 0, total = 0;
for (long long value : samples) {
    active = value < threshold ? active + 1 : 0;
    total += active;
}
return total;''',
                    lambda a, t: sum(next((j for j in range(i + 1, len(a)) if a[j] >= t), len(a)) - i
                                     for i, x in enumerate(a) if x < t),
                    'Medium', 'threshold')
    yield Statistic('Longest Climb in {}',
                    'Return the length of the longest strictly increasing contiguous block. Measure length in observations, including the first one in the block.',
                    'An equal observation breaks the climb.',
                    'Every event starts a new singleton block or extends the preceding increasing block by one.',
                    '''int best = 1, run = 1;
for (int i = 1; i < n; ++i) {
    run = samples[i] > samples[i - 1] ? run + 1 : 1;
    best = std::max(best, run);
}
return best;''',
                    lambda a: max((len(s) for s in intervals(a) if all(x < y for x, y in zip(s, s[1:]))), default=0))
    yield Statistic('{} Lower Median Loss',
                    'Find the lower median of the observations and return the sum of their absolute distances to it. For even n use the smaller middle observation.',
                    'In zero-based sorted order the lower median is at index floor((n − 1) / 2).',
                    'Sort to locate the common center, then sum the absolute correction at each observation. The lower median minimizes this loss among constant choices.',
                    '''std::sort(samples.begin(), samples.end());
const long long center = samples[(n - 1) / 2];
long long loss = 0;
for (long long value : samples) {
    loss += std::abs(value - center);
}
return loss;''',
                    lambda a: min((sum(abs(y - x) for y in a) for x in a), default=0),
                    'Medium', time='O(n log n)')
    yield Statistic('Peak {} Window Sum',
                    'Return the largest sum over exactly width consecutive observations. Include negative sums. Return zero if no complete window exists.',
                    'On a full window subtract the departing value each time a new value arrives.',
                    'Initialize the best sum from a real window so an all-negative series cannot be beaten by an empty window. Each subsequent update takes constant time.',
                    '''if (n < width) return 0;
long long total = std::accumulate(samples.begin(), samples.begin() + width, 0LL);
long long best = total;
for (int i = width; i < n; ++i) {
    total += samples[i] - samples[i - width];
    best = std::max(best, total);
}
return best;''',
                    lambda a, w: max(map(sum, windows(a, w)), default=0), 'Medium', 'width')
    yield Statistic('{} Window Floors',
                    'For each complete window of width consecutive observations, take its minimum. Return the sum of all those minima, including repeated values. Return zero if no complete window exists.',
                    'A later, smaller value permanently supersedes an earlier, larger candidate for minimum.',
                    'Keep candidate indices in a deque with increasing values, dropping expired indices at the front. Each index enters and leaves once.',
                    '''std::deque<int> candidates;
long long total = 0;
for (int i = 0; i < n; ++i) {
    while (!candidates.empty() && candidates.front() <= i - width) candidates.pop_front();
    while (!candidates.empty() && samples[candidates.back()] >= samples[i]) candidates.pop_back();
    candidates.push_back(i);
    if (i + 1 >= width) total += samples[candidates.front()];
}
return total;''',
                    lambda a, w: sum(map(min, windows(a, w))), 'Hard', 'width')
    yield Statistic('Widest {} Window',
                    'For every contiguous block of exactly width observations compute its range, the maximum minus the minimum. Return the largest such range, or zero when there is no complete block.',
                    'A multiset can hold equal observations and expose both extremes of the current window.',
                    'Insert the arriving observation and erase one copy of the departing observation. The distance between the first and last elements is the current range.',
                    '''std::multiset<long long> window;
long long widest = 0;
for (int i = 0; i < n; ++i) {
    window.insert(samples[i]);
    if (i >= width) window.erase(window.find(samples[i - width]));
    if (i + 1 >= width) widest = std::max(widest, *window.rbegin() - *window.begin());
}
return widest;''',
                    lambda a, w: max((max(s) - min(s) for s in windows(a, w)), default=0),
                    'Medium', 'width', 'O(n log n)')
    yield Statistic('{} Record Wait',
                    'For each observation, find the next strictly greater observation. Sum the waiting times in event steps for all such pairs. Ignore observations that never see a higher value.',
                    'Retain the indices whose first larger successor is still unknown.',
                    'Use a stack with nonincreasing values. A new observation resolves each smaller value it pops, and each index is popped at most once.',
                    '''std::vector<int> pending;
long long delay = 0;
for (int i = 0; i < n; ++i) {
    while (!pending.empty() && samples[pending.back()] < samples[i]) {
        delay += i - pending.back();
        pending.pop_back();
    }
    pending.push_back(i);
}
return delay;''',
                    lambda a: sum(next((j - i for j in range(i + 1, len(a)) if a[j] > x), 0)
                                  for i, x in enumerate(a)), 'Hard')
    yield Statistic('Longest Stable Band in {}',
                    'Find the longest contiguous block whose maximum and minimum differ by at most tolerance. Return its length in observations.',
                    'Adding an observation can only widen a range. Move the left boundary forward until the tolerance is satisfied.',
                    'Maintain a sliding multiset with multiplicities. For a fixed right edge the earliest valid left edge gives the largest valid block ending there.',
                    '''std::multiset<long long> window;
int left = 0, longest = 0;
for (int i = 0; i < n; ++i) {
    window.insert(samples[i]);
    while (*window.rbegin() - *window.begin() > tolerance) {
        window.erase(window.find(samples[left++]));
    }
    longest = std::max(longest, i - left + 1);
}
return longest;''',
                    lambda a, t: max((len(s) for s in intervals(a) if max(s) - min(s) <= t), default=0),
                    'Hard', 'tolerance', 'O(n log n)')
    yield Statistic('{} Repeat Distance',
                    'Return the largest number of event steps separating two equal observations, or zero if no value occurs twice.',
                    'For each value, the earliest occurrence is the best possible start for all later matches.',
                    'Insert a value and its index the first time it appears. Every further occurrence can extend its maximum separation from that same index.',
                    '''std::map<long long, int> first;
int longest = 0;
for (int i = 0; i < n; ++i) {
    const auto entry = first.emplace(samples[i], i);
    longest = std::max(longest, i - entry.first->second);
}
return longest;''',
                    lambda a: max((len(s) - 1 for s in intervals(a) if s[0] == s[-1]), default=0),
                    'Medium', time='O(n log n)')
    yield Statistic('Distinct {} Streak',
                    'Return the length of the longest contiguous block in which no value appears twice.',
                    'A repeat can force the left boundary forward but never backward.',
                    'The new observation is the only value that could create a duplicate in the existing block. Skip past its most recent occurrence if that occurrence was still inside.',
                    '''std::map<long long, int> afterLast;
int left = 0, best = 0;
for (int i = 0; i < n; ++i) {
    left = std::max(left, afterLast[samples[i]]);
    best = std::max(best, i - left + 1);
    afterLast[samples[i]] = i + 1;
}
return best;''',
                    lambda a: max((len(s) for s in intervals(a) if len(set(s)) == len(s)), default=0),
                    'Medium', time='O(n log n)')
    yield Statistic('Equal {} Pairs',
                    'Count unordered pairs of distinct events that produced the same observation. The events need not be adjacent.',
                    'A new occurrence contributes one pair for each prior occurrence of its value.',
                    'Accumulate counts from a frequency map before incrementing each frequency. Use a 64-bit result because a flat tape has n(n − 1) / 2 pairs.',
                    '''std::map<long long, int> count;
long long pairs = 0;
for (long long value : samples) {
    pairs += count[value];
    ++count[value];
}
return pairs;''',
                    lambda a: sum(v * (v - 1) // 2 for v in Counter(a).values()), 'Medium', time='O(n log n)')
    yield Statistic('Ordered {} Subsequence',
                    'Return the largest number of observations you can keep in their original order while making the retained sequence nondecreasing. You may discard observations anywhere in the tape.',
                    'For a subsequence of any fixed length, a smaller end value leaves at least as many future extensions.',
                    'Store the smallest attainable tail for each length. An upper-bound search places a value after all equal tails, allowing ties to extend a chain.',
                    '''std::vector<long long> tails;
for (long long value : samples) {
    auto start = std::upper_bound(tails.begin(), tails.end(), value);
    if (start == tails.end()) tails.push_back(value);
    else *start = value;
}
return tails.size();''',
                    longest_chain, 'Hard', time='O(n log n)')
    yield Statistic('{} Inversions',
                    'Count pairs of events i < j where the earlier observation is strictly larger than the later one.',
                    'Sort a copy of the values for coordinate compression and count observations up to the current rank.',
                    'Store frequencies by rank in a Fenwick tree. The number of prior observations minus the count at or below this rank gives strict inversions ending here.',
                    '''auto sorted = samples;
std::sort(sorted.begin(), sorted.end());
std::vector<int> tree(n + 1);
long long inversions = 0;
for (int i = 0; i < n; ++i) {
    const int rank = 1 + (std::lower_bound(sorted.begin(), sorted.end(), samples[i]) - sorted.begin());
    int noLarger = 0;
    for (int j = rank; j > 0; j -= j & -j) noLarger += tree[j];
    inversions += i - noLarger;
    for (int j = rank; j <= n; j += j & -j) ++tree[j];
}
return inversions;''',
                    lambda a: sum(s[0] > s[-1] for s in intervals(a)), 'Hard', time='O(n log n)')
    yield Statistic('{} Rank Gap',
                    'In sorted order, find the largest gap between adjacent observations. Return zero if fewer than two observations exist.',
                    'Sorting brings neighboring price or quantity ranks next to one another.',
                    'After sorting with duplicates retained, the only gaps between adjacent ranks are the differences of successive array elements.',
                    '''std::sort(samples.begin(), samples.end());
long long best = 0;
for (int i = 1; i < n; ++i) {
    best = std::max(best, samples[i] - samples[i - 1]);
}
return best;''',
                    lambda a: max((b - x for x, b in zip(sorted(a), sorted(a)[1:])), default=0),
                    'Medium', time='O(n log n)')
    yield Statistic('Longest {} Recovery',
                    'For each observation, measure the wait until the first later observation at least as large. Return the longest such wait in event steps. Ignore observations that have no qualifying successor.',
                    'Treat a tie as a recovery. Only observations still waiting belong on the stack.',
                    'The stack holds unresolved events with strictly decreasing values. A new observation is the first recovery for every index it removes.',
                    '''std::vector<int> pending;
int longest = 0;
for (int i = 0; i < n; ++i) {
    while (!pending.empty() && samples[pending.back()] <= samples[i]) {
        longest = std::max(longest, i - pending.back());
        pending.pop_back();
    }
    pending.push_back(i);
}
return longest;''',
                    lambda a: max((next((j - i for j in range(i + 1, len(a)) if a[j] >= x), 0)
                                   for i, x in enumerate(a)), default=0), 'Hard')
    yield Statistic('{} Breakout Windows',
                    'Count complete windows of exactly width observations in which the last value is strictly greater than every earlier value in the window. A window of one observation qualifies.',
                    'Maintain previous candidates in decreasing order and check the current value before inserting it.',
                    'Evict indices to the left of the window. A strict breakout beats even the largest preceding candidate, while a tie fails. Each index enters and leaves the deque at most once.',
                    '''std::deque<int> prior;
int breakouts = 0;
for (int i = 0; i < n; ++i) {
    while (!prior.empty() && prior.front() <= i - width) prior.pop_front();
    if (i + 1 >= width && (prior.empty() || samples[i] > samples[prior.front()])) {
        ++breakouts;
    }
    while (!prior.empty() && samples[prior.back()] <= samples[i]) prior.pop_back();
    prior.push_back(i);
}
return breakouts;''',
                    lambda a, w: sum(all(x < s[-1] for x in s[:-1]) for s in windows(a, w)), 'Hard', 'width')
    yield Statistic('{} Best Scheduled Pair',
                    'Select two observations separated by at least width event steps. Return the maximum sum of a selected pair, or zero if no pair is eligible. A feasible pair must be selected even if all sums are negative.',
                    'At each right endpoint one new left endpoint becomes eligible.',
                    'Keep the greatest observation in the eligible prefix. Initialize from an actual pair so negative values are handled correctly.',
                    '''if (width >= n) return 0;
long long leftBest = samples[0], best = samples[0] + samples[width];
for (int i = width; i < n; ++i) {
    leftBest = std::max(leftBest, samples[i - width]);
    best = std::max(best, leftBest + samples[i]);
}
return best;''',
                    lambda a, w: max((s[0] + s[-1] for s in intervals(a) if len(s) > w), default=0),
                    'Medium', 'width')
    yield Statistic('Distinct {} Window High',
                    'Find the maximum number of distinct values in any block of exactly width consecutive observations. Return zero when no complete block exists.',
                    'Use counts so that expiring one occurrence of a repeated value keeps the other occurrences active.',
                    'Update the frequency map for both ends of the window, deleting a key only when its last occurrence leaves. The map size counts distinct observations.',
                    '''std::map<long long, int> frequency;
int best = 0;
for (int i = 0; i < n; ++i) {
    ++frequency[samples[i]];
    if (i >= width) {
        const long long old = samples[i - width];
        if (--frequency[old] == 0) frequency.erase(old);
    }
    if (i + 1 >= width) best = std::max(best, static_cast<int>(frequency.size()));
}
return best;''',
                    lambda a, w: max((len(set(s)) for s in windows(a, w)), default=0),
                    'Medium', 'width', 'O(n log n)')
    yield Statistic('Tightest {} Cluster',
                    'Choose width observations from anywhere in the tape. Return the smallest possible difference between their maximum and minimum values. If fewer than width observations exist, return zero.',
                    'In value order, selecting a continuous block can only improve on a selection with gaps.',
                    'Sort the observations. Every interval containing at least the desired number of points contains a full block of width consecutive sorted values. Check the endpoint distance for each such block.',
                    '''if (n < width) return 0;
std::sort(samples.begin(), samples.end());
long long best = samples[width - 1] - samples[0];
for (int i = width; i < n; ++i) {
    best = std::min(best, samples[i] - samples[i - width + 1]);
}
return best;''',
                    lambda a, w: min((max(s) - min(s) for s in windows(sorted(a), w)), default=0),
                    'Medium', 'width', 'O(n log n)')


PARAMETER_LIMITS = {
    'threshold': 'threshold is an integer from −10¹² to 10¹².',
    'target': 'target is an integer from −10¹² to 10¹².',
    'tolerance': 'tolerance is an integer from 0 to 10¹².',
    'width': '1 ≤ width ≤ 100,000. It can exceed the length of the tape.',
}


def arguments(parameter, series, index):
    if not parameter:
        return []
    if parameter == 'width':
        return [(3, 1, 2, 1, 4, 6, 6, 4, 3, 7, 6, 12)[index]]
    if parameter == 'tolerance':
        return [(max(series) - min(series)) // 2 if series and index not in (3, 6, 9) else 0]
    if not series:
        return [0]
    if index == 8:
        return [max(series) + 1]
    if index in (5, 10):
        return [min(series) - 1]
    if index == 9:
        return [0]
    return [sorted(series)[len(series) // 2] if index % 2 == 0 else series[-1]]


def fixtures(signal, statistic):
    examples = []
    for index in range(len(TAPES)):
        rows = tape(index, sum(map(ord, signal.name + statistic.title)))
        series = signal.oracle(rows)
        args = [[row[field] for row in rows] for field in signal.fields.split()]
        params = arguments(statistic.parameter, series, index)
        result = statistic.oracle(series, *params)
        examples.append({'input': json.dumps([*args, *params])[1:-1], 'expected': str(result)})
    return examples


def editor(signal, statistic, function):
    fields = signal.fields.split()
    params = [f'const std::vector<int>& {key}' for key in fields]
    if statistic.parameter:
        scalar = 'int' if statistic.parameter == 'width' else 'long long'
        params.append(f'{scalar} {statistic.parameter}')
    signature = f'long long {function}(\n    ' + ',\n    '.join(params) + ') {\n'
    setup = f'const int n = static_cast<int>({fields[0]}.size());\n'
    setup += 'if (n == 0) return 0;\nstd::vector<long long> samples;\nsamples.reserve(n);\n'
    if signal.prepare:
        setup += signal.prepare + '\n'
    body = (setup + 'for (int i = 0; i < n; ++i) {\n'
            + indent(signal.cpp, '    ') + '\n}\n\n' + statistic.cpp)
    includes = {'algorithm', 'vector'}
    for token, library in [('std::abs', 'cstdlib'), ('std::map', 'map'), ('std::multiset', 'set'),
                           ('std::accumulate', 'numeric'), ('std::deque', 'deque'),
                           ('std::priority_queue', 'queue'), ('std::greater', 'functional')]:
        if token in body:
            includes.add(library)
    header = ''.join(f'#include <{library}>\n' for library in sorted(includes)) + '\n' + signature
    starter = header + '    // TODO: Process the event tape.\n    return 0;\n}'
    return starter, header + indent(body, '    ') + '\n}'


def challenge(position, signal, statistic):
    title = statistic.title.format(signal.name)
    words = re.findall('[a-zA-Z0-9]+', title)
    slug = 'stream-' + '-'.join(word.lower() for word in words)
    function = 'stream' + ''.join(word.capitalize() for word in words)
    starter, reference = editor(signal, statistic, function)
    levels = ['Easy', 'Medium', 'Hard']
    difficulty = max(signal.level, statistic.level, key=levels.index)
    complexity = 'O(n log n)' if 'O(n log n)' in (signal.time, statistic.time) else 'O(n)'
    limits = ['Input vectors contain n events in time order, with 0 ≤ n ≤ 100,000.']
    for field in signal.fields.split():
        if field == 'time':
            limits.append('time contains nondecreasing timestamps from 0 to 1,000,000,000 microseconds.')
        elif field == 'side':
            limits.append('side is +1 for a buy and −1 for a sell.')
        else:
            limits.append(f'{field} takes values from {DOMAINS[field]}.')
    if statistic.parameter:
        limits.append(PARAMETER_LIMITS[statistic.parameter])
    limits.append(f'Use 64-bit arithmetic for aggregates. Aim for {complexity} time.')
    examples = fixtures(signal, statistic)
    assert len({case['input'] for case in examples}) == 12
    return dict(
        position=position, slug=slug, title=title, summary=f'{signal.name}. {statistic.request}',
        topic=signal.topic, difficulty=difficulty, description=[
            signal.rule, statistic.request, 'An empty tape always returns zero.',
        ], constraints=limits, hint=statistic.hint, starter=starter, reference=reference,
        explanation=f'{signal.strategy} {statistic.explanation} The algorithm uses {complexity} time and O(n) auxiliary space.',
        functionName=function, cases=examples[:7],
    ), dict(functionName=function, cases=examples[7:])


# Each row fixes the eight objectives assigned to a market rule. Keep their
# order stable because the positions persist in saved links and progress.
STATISTIC_KEYS = (
    'magnitude range first quartile variation drop rise reversal '
    'breaches streak crossing excess distance debt climb loss '
    'peak floors widest wait band repeat distinct pairs '
    'chain inversions rank recovery breakout pair diversity tightest '
).split()

OBJECTIVES = {
    'Displayed Imbalance': 'magnitude debt rank reversal band range widest recovery',
    'Midpoint Slippage': 'reversal band range crossing recovery breaches repeat first',
    'Auction Volume': 'climb recovery breaches repeat first loss rise streak',
    'Queue Allocation': 'repeat first loss breakout streak distinct excess peak',
    'Limit Order Headroom': 'pair streak distinct quartile peak magnitude crossing pairs',
    'Fill Shortfall': 'quartile peak pair crossing pairs variation floors diversity',
    'Odd Lot Residue': 'crossing pairs widest floors diversity climb inversions drop',
    'Quote Dislocation': 'floors diversity wait chain drop repeat tightest distance',
    'Depth Notional': 'chain drop inversions tightest distance rank rise wait',
    'Inventory After Routing': 'tightest distance repeat rise wait reversal climb rank',
    'Pro Rata Fills': 'rise wait tightest debt rank floors band range',
    'Trade Pressure': 'debt rank crossing band range inversions recovery breaches',
    'Microprice Premium': 'band variation climb recovery breaches pair first loss',
    'Lit Participation': 'recovery breaches repeat first loss breakout streak distinct',
    'Last Trade Move': 'first loss breakout streak distinct crossing peak pair',
    'Spread Shock': 'streak distinct quartile peak pair crossing pairs variation',
    'Trade Inventory': 'peak pair excess pairs variation floors diversity climb',
    'Resting Orders': 'pairs rise floors diversity excess chain drop widest',
    'VWAP Deviation': 'diversity widest chain drop inversions tightest distance magnitude',
    'Three-Trade Range': 'drop inversions tightest distance magnitude reversal wait quartile',
    'Quote Interarrival Time': 'distance tightest rise wait reversal debt rank crossing',
    'Sequence Gaps': 'wait magnitude debt rank widest band quartile repeat',
    'Distance from High': 'rank reversal band range climb recovery breaches inversions',
    'Queue Workload': 'range climb recovery breaches debt first loss breakout',
    'Aggressor Streak Volume': 'breaches crossing first loss breakout streak distinct reversal',
    'Execution Markout': 'loss breakout streak distinct quartile peak pair band',
    'Expiry Window Volume': 'distinct quartile peak pair excess pairs variation floors',
    'Route Backlog': 'variation excess pairs reversal widest diversity repeat chain',
    'Local Tick Move': 'excess floors diversity climb chain drop widest tightest',
    'Order Amendments': 'widest chain drop inversions tightest distance breakout rise',
    'Active Price Levels': 'breakout first distance magnitude rise wait debt climb',
    'Inside Bid Size': 'inversions rise wait variation debt rank reversal band',
    'Consolidated Spread': 'magnitude debt rank excess band range chain recovery',
    'Open Order Volume': 'reversal band range widest recovery breaches magnitude first',
    'Price Improvement': 'climb recovery breaches repeat first loss range streak',
    'Venue Silence': 'repeat variation loss breakout streak distinct excess peak',
    'Gross Venue Exposure': 'breakout streak distinct quartile peak pair excess pairs',
    'Venue Fill Average': 'quartile peak pair crossing pairs variation floors diversity',
    'Oldest Quote Age': 'excess pairs variation floors diversity climb chain drop',
    'Price Level Turnover': 'floors diversity widest chain drop inversions tightest distance',
    'Market Leader Gap': 'chain drop inversions tightest distance magnitude rise wait',
    'Running Median Price': 'range distance magnitude rise wait quartile debt rank',
}


def problems():
    signals = [*snapshots(), *path_signals(), *keyed_signals()]
    metrics = dict(zip(STATISTIC_KEYS, statistics(), strict=True))
    # Interleave different market rules before revisiting the same tape type.
    for block in range(8):
        for index, signal in enumerate(signals):
            key = OBJECTIVES[signal.name].split()[block]
            yield challenge(29 + block * len(signals) + index, signal, metrics[key])
