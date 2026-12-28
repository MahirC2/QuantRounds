export type Problem = {
  slug: string;
  title: string;
  summary: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  description: string[];
  constraints: string[];
  hint: string;
  starter: string;
  reference: string;
  explanation: string;
  cases: { input: string; expression: string; expected: string }[];
};

// The displayed arguments and the C++ initializer lists share one source of truth.
function casesFor(name: string, examples: [string, string][]): Problem['cases'] {
  return examples.map(([input, expected]) => ({
    input,
    expression: `${name}(${input.replaceAll('[', '{').replaceAll(']', '}')})`,
    expected,
  }));
}

export const problems: Problem[] = [
  {
    slug: 'market-data-gap',
    title: 'Market Data Gap',
    summary: 'Detect the first missing message in a stream of exchange sequence numbers.',
    topic: 'Market Data',
    difficulty: 'Easy',
    description: [
      'An exchange numbers each message one higher than the previous one. Your feed handler receives a strictly increasing list of sequence numbers, but some messages may have been lost.',
      'Return the first missing sequence number between the first and last received messages. Return -1 if there is no gap or if fewer than two messages arrived.',
    ],
    constraints: [
      '0 ≤ seq.size() ≤ 100,000',
      '1 ≤ seq[i] ≤ 10¹²',
      'seq[i] < seq[i + 1] for every adjacent pair',
    ],
    hint: 'For each adjacent pair, what number should have followed the smaller one?',
    starter: `#include <vector>

long long firstGap(const std::vector<long long>& seq) {
    // TODO: Find the first missing sequence number.
    return -1;
}`,
    reference: `#include <vector>

long long firstGap(const std::vector<long long>& seq) {
    for (std::size_t i = 1; i < seq.size(); ++i) {
        const long long expected = seq[i - 1] + 1;
        if (seq[i] != expected) {
            return expected;
        }
    }
    return -1;
}`,
    explanation:
      'Scan the sorted feed from left to right. At the first jump, the previous sequence number plus one is the earliest missing message. Starting at index 1 also handles empty and single-message feeds. The scan takes O(n) time and O(1) extra space.',
    cases: casesFor('firstGap', [
      ['[101, 102, 104]', '103'],
      ['[7, 8, 9, 10]', '-1'],
      ['[2, 6, 7, 10]', '3'],
      ['[]', '-1'],
      ['[42]', '-1'],
      ['[2147483647, 2147483649]', '2147483648'],
      ['[91, 92, 93, 94, 99]', '95'],
    ]),
  },
  {
    slug: 'tightest-spread',
    title: 'Tightest Spread',
    summary: 'Compare bid and ask prices to find the tightest valid spread in a stream of quotes.',
    topic: 'Trading Systems',
    difficulty: 'Easy',
    description: [
      'Each index in bids and asks represents one quote. Its spread is the ask price minus the bid price, measured in ticks.',
      'Return the zero-based index of the smallest nonnegative spread. Keep the earliest index on a tie. Skip quotes where the ask is below the bid, and return -1 if no valid quote remains.',
    ],
    constraints: [
      '0 ≤ bids.size() = asks.size() ≤ 100,000',
      '1 ≤ bids[i], asks[i] ≤ 10¹²',
    ],
    hint: 'A zero spread is valid. Update the best index only when the spread strictly improves.',
    starter: `#include <vector>

int tightestSpread(const std::vector<long long>& bids,
                   const std::vector<long long>& asks) {
    // TODO: Find the earliest quote with the tightest valid spread.
    return -1;
}`,
    reference: `#include <vector>

int tightestSpread(const std::vector<long long>& bids,
                   const std::vector<long long>& asks) {
    int best = -1;
    long long smallest = 0;
    for (std::size_t i = 0; i < bids.size(); ++i) {
        const long long spread = asks[i] - bids[i];
        if (spread >= 0 && (best == -1 || spread < smallest)) {
            best = static_cast<int>(i);
            smallest = spread;
        }
    }
    return best;
}`,
    explanation:
      'Track the index and width of the best valid quote so far. The first nonnegative spread initializes the result. A strict comparison keeps the earlier quote on ties. This takes O(n) time and O(1) extra space.',
    cases: casesFor('tightestSpread', [
      ['[100, 102, 104], [105, 103, 107]', '1'],
      ['[300, 303, 305], [302, 303, 307]', '1'],
      ['[20, 31, 40], [21, 30, 41]', '0'],
      ['[11, 20], [10, 19]', '-1'],
      ['[], []', '-1'],
      ['[3000000000, 4], [6000000000, 5]', '1'],
      ['[2, 8, 9, 1], [1, 20, 8, 4]', '3'],
    ]),
  },
  {
    slug: 'latency-percentile',
    title: 'Latency Percentile',
    summary: 'Find the p99 latency of a trading gateway without sorting every sample.',
    topic: 'Performance',
    difficulty: 'Medium',
    description: [
      'A gateway records message latencies in nanoseconds. Given the unsorted samples and an integer percentile p, return the nearest-rank latency.',
      'With n samples sorted in ascending order, the answer is the value at one-based rank ⌈p × n / 100⌉. Count duplicates separately. Return -1 for an empty sample.',
    ],
    constraints: [
      '0 ≤ samples.size() ≤ 1,000,000',
      '0 ≤ samples[i] ≤ 10¹²',
      '1 ≤ p ≤ 100',
      'Aim for O(n) average time.',
    ],
    hint: 'Find the target index using integer arithmetic. Which standard algorithm can place a single element in its sorted position?',
    starter: `#include <algorithm>
#include <vector>

long long latencyPercentile(std::vector<long long> samples, int p) {
    // TODO: Select the sample at the nearest rank.
    return -1;
}`,
    reference: `#include <algorithm>
#include <vector>

long long latencyPercentile(std::vector<long long> samples, int p) {
    if (samples.empty()) {
        return -1;
    }
    const std::size_t rank = (p * samples.size() + 99) / 100;
    auto target = samples.begin() + (rank - 1);
    std::nth_element(samples.begin(), target, samples.end());
    return *target;
}`,
    explanation:
      'Adding 99 before dividing by 100 rounds the positive rank up exactly. Subtract one to convert it to a vector index. std::nth_element places the requested value at that index in O(n) average time, working on the vector passed by value.',
    cases: casesFor('latencyPercentile', [
      ['[48, 12, 81, 15, 20], 99', '81'],
      ['[8, 2, 10, 4], 50', '4'],
      ['[3, 9, 3, 7, 3, 1], 60', '3'],
      ['[78, 5, 90, 2, 6, 14, 7, 12, 1, 3], 90', '78'],
      ['[4000000000, 6000000000], 100', '6000000000'],
      ['[17, 0, 22], 1', '0'],
      ['[], 95', '-1'],
    ]),
  },
  {
    slug: 'ring-buffer-overruns',
    title: 'Ring Buffer Overruns',
    summary: 'Track unread messages as a fixed-size buffer fills up and overwrites older data.',
    topic: 'Data Structures',
    difficulty: 'Medium',
    description: [
      'A feed handler writes message IDs to an initially empty ring buffer with the given capacity. Process events in order. A positive event writes that ID. If the buffer is full, the write overwrites the oldest unread ID.',
      'A zero event reads and removes the oldest unread ID. Ignore reads from an empty buffer. Return the sum of all IDs successfully read, excluding any still buffered at the end.',
    ],
    constraints: [
      '1 ≤ capacity ≤ 100,000',
      '0 ≤ events.size() ≤ 200,000',
      '0 ≤ events[i] ≤ 10¹⁰',
      'Use O(capacity) storage and O(1) time per event.',
    ],
    hint: 'Track the oldest unread slot and the number of occupied slots. A write to a full buffer also moves the oldest slot forward.',
    starter: `#include <vector>

long long readSum(int capacity, const std::vector<long long>& events) {
    // TODO: Simulate reads and overwrites in a fixed-size buffer.
    return 0;
}`,
    reference: `#include <vector>

long long readSum(int capacity, const std::vector<long long>& events) {
    std::vector<long long> buffer(capacity);
    int head = 0;
    int size = 0;
    long long sum = 0;
    for (long long id : events) {
        if (id == 0) {
            if (size > 0) {
                sum += buffer[head];
                head = (head + 1) % capacity;
                --size;
            }
        } else {
            buffer[(head + size) % capacity] = id;
            if (size == capacity) {
                head = (head + 1) % capacity;
            } else {
                ++size;
            }
        }
    }
    return sum;
}`,
    explanation:
      'The head points to the next ID to read. The next write goes at (head + size) modulo capacity, which wraps back to the head when full. Advance the head on an overwrite or a successful read. Each event takes O(1) time and the buffer uses O(capacity) space.',
    cases: casesFor('readSum', [
      ['2, [10, 20, 30, 0, 0]', '50'],
      ['3, [0, 7, 8, 0, 9]', '7'],
      ['1, [6, 9, 0, 0, 5, 0]', '14'],
      ['3, [1, 2, 3, 0, 4, 5, 0, 6, 0]', '8'],
      ['2, [1, 2, 3, 4]', '0'],
      ['4, []', '0'],
      ['2, [3000000000, 3000000000, 0, 0]', '6000000000'],
    ]),
  },
  {
    slug: 'sweep-the-book',
    title: 'Sweep the Book',
    summary: 'Match incoming buy orders against sell orders at the best available prices.',
    topic: 'Order Books',
    difficulty: 'Hard',
    description: [
      'Process events on an initially empty sell order book. Each event is a pair [price, quantity]. A positive price sets the total quantity available at that price, replacing any previous quantity. A quantity of zero removes that price level.',
      'A negative price is a buy order with a limit of its absolute value. Buy up to the requested quantity from the cheapest available prices first, paying each level’s price. Never pay more than the limit.',
      'Reduce the available quantities after each fill. Discard any unfilled part of a buy order immediately. Return the total amount spent across all buy orders.',
    ],
    constraints: [
      '0 ≤ events.size() ≤ 100,000',
      'Each event has exactly two integers.',
      '1 ≤ |price| ≤ 1,000,000',
      '0 ≤ quantity ≤ 1,000,000',
      'Aim for O(n log n) total time.',
    ],
    hint: 'Keep active prices in an ordered map. A buy can remove several levels, but each level must have been added before it can be removed.',
    starter: `#include <algorithm>
#include <map>
#include <vector>

long long totalSpent(const std::vector<std::vector<long long>>& events) {
    // TODO: Apply price updates and fill buy orders.
    return 0;
}`,
    reference: `#include <algorithm>
#include <map>
#include <vector>

long long totalSpent(const std::vector<std::vector<long long>>& events) {
    std::map<long long, long long> asks;
    long long spent = 0;
    for (const auto& event : events) {
        const long long price = event[0];
        long long quantity = event[1];
        if (price > 0) {
            if (quantity == 0) {
                asks.erase(price);
            } else {
                asks[price] = quantity;
            }
            continue;
        }
        while (quantity > 0 && !asks.empty()) {
            auto best = asks.begin();
            if (best->first > -price) {
                break;
            }
            const long long fill = std::min(quantity, best->second);
            spent += fill * best->first;
            quantity -= fill;
            best->second -= fill;
            if (best->second == 0) {
                asks.erase(best);
            }
        }
    }
    return spent;
}`,
    explanation:
      'An ordered map exposes the cheapest active sell price at its first entry. Stop a buy as soon as its quantity runs out, the book empties, or the best price exceeds the limit. Each fill finishes a buy or removes an existing level, so there are O(n) fills in total. Map updates bring the total time to O(n log n) with O(n) space.',
    cases: casesFor('totalSpent', [
      ['[[102, 4], [100, 2], [-102, 3]]', '302'],
      ['[[10, 4], [-9, 2], [-10, 1], [-10, 5]]', '40'],
      ['[[11, 8], [11, 2], [12, 1], [-12, 6]]', '34'],
      ['[[3, 5], [3, 0], [8, 1], [-9, 2]]', '8'],
      ['[[-50, 7], [40, 3], [-40, 1]]', '40'],
      ['[]', '0'],
      ['[[1000000, 1000000], [-1000000, 1000000]]', '1000000000000'],
    ]),
  },
];
