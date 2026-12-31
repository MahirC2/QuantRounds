"""Build two-stage systems exercises with independent Python and C++ solutions.

A trace defines how to reconstruct one measurement after each event. A query
specifies what the engineer needs to learn about those measurements. Stable
slots pair each trace with six different query algorithms.
"""

import json
import random
import re
from collections import Counter, deque
from itertools import accumulate, combinations
from textwrap import dedent, indent
from typing import NamedTuple


class Trace(NamedTuple):
    name: str
    topic: str
    inputs: str
    rule: str
    hint: str
    oracle: object
    initialize: str
    update: str
    level: int = 0


class Query(NamedTuple):
    name: str
    task: str
    hint: str
    explanation: str
    oracle: object
    code: str
    parameter: str = ''
    level: int = 1


# Small exhaustive oracles are practical for the examples, including the
# private fixtures. The published C++ solutions handle full-sized traces.
def rising_subsequence(values):
    lengths = []
    for i, value in enumerate(values):
        lengths.append(1 + max((lengths[j] for j in range(i) if values[j] < value), default=0))
    return max(lengths)


def partition_bound(values, groups):
    best = [0] + [sum(values)] * len(values)
    for _ in range(groups):
        best = [0] + [
            min(max(best[j], sum(values[j:i])) for j in range(i))
            for i in range(1, len(values) + 1)
        ]
    return best[-1]


def independent_sum(values):
    if not values:
        return 0
    return max(independent_sum(values[1:]), values[0] + independent_sum(values[2:]))


def segments(values):
    for left in range(len(values)):
        for right in range(left + 1, len(values) + 1):
            yield values[left:right]


def windows(values, width):
    return [values[i:i + width] for i in range(len(values) - width + 1)]


def queries():
    # One query from each group exercises a different part of the toolchain.
    yield [
        Query('First Peak in', 'Return the zero-based index of the first maximum sample.',
              'Only replace a candidate when the next value is strictly larger.',
              'A strict comparison keeps the first occurrence on a tie. One pass suffices.',
              lambda s: s.index(max(s)), """
              int peak = 0;
              for (int i = 1; i < n; ++i) {
                  if (samples[i] > samples[peak]) {
                      peak = i;
                  }
              }
              return peak;""", level=0),
        Query('Total Variation of', 'Return the sum of the absolute differences between consecutive samples. A single sample contributes zero.',
              'Start the comparison at the second event.',
              'Each adjacent pair contributes one nonnegative distance. Add the distances in a 64-bit accumulator.',
              lambda s: sum(abs(a - b) for a, b in zip(s, s[1:])), """
              long long distance = 0;
              for (int i = 1; i < n; ++i) {
                  distance += std::abs(samples[i] - samples[i - 1]);
              }
              return distance;""", level=0),
        Query('Record Highs in', 'Count samples strictly larger than all earlier samples. The first sample always counts.',
              'Compare against the peak before updating it.',
              'Scan while maintaining the largest sample seen. A tie with an earlier peak adds no record.',
              lambda s: sum(s[i] > max(s[:i], default=-1) for i in range(len(s))), """
              long long peak = -1;
              int records = 0;
              for (long long value : samples) {
                  if (value > peak) {
                      ++records;
                      peak = value;
                  }
              }
              return records;""", level=0),
        Query('Isolated Spikes in', 'Count interior samples strictly larger than both immediate neighbors. Ignore both endpoints.',
              'Each decision needs a complete triplet.',
              'Test a sample only when both neighbors are available. A plateau cannot contribute a strict local peak.',
              lambda s: sum(x < y > z for x, y, z in zip(s, s[1:], s[2:])), """
              int spikes = 0;
              for (int i = 1; i + 1 < n; ++i) {
                  if (samples[i] > samples[i - 1] && samples[i] > samples[i + 1]) {
                      ++spikes;
                  }
              }
              return spikes;""", level=0),
        Query('Above-Average Readings in', 'Return the number of samples strictly above the arithmetic mean of the full trace.',
              'Cross-multiply to handle fractional means exactly.',
              'Sum once, then compare n times each measurement with the total. This avoids rounding and takes linear time.',
              lambda s: sum(x * len(s) > sum(s) for x in s), """
              const long long total = std::accumulate(samples.begin(), samples.end(), 0LL);
              int count = 0;
              for (long long value : samples) {
                  if (value * n > total) {
                      ++count;
                  }
              }
              return count;""", level=0),
    ]
    yield [
        Query('Unbroken Climb in', 'Return the number of samples in the longest contiguous strictly increasing run.',
              'A tie resets the current run to length one.',
              'Extend a run exactly when the next sample exceeds its predecessor. The maximum run length seen during the scan is the answer.',
              lambda s: max(len(w) for w in segments(s) if all(a < b for a, b in zip(w, w[1:]))), """
              int best = 1, length = 1;
              for (int i = 1; i < n; ++i) {
                  length = samples[i] > samples[i - 1] ? length + 1 : 1;
                  best = std::max(best, length);
              }
              return best;""", level=0),
        Query('Largest Later Drop in', 'Return the largest decline from an earlier sample to a later one. Return zero if the trace never declines.',
              'For a fixed ending point, which earlier sample would maximize the drop?',
              'Maintain the largest prior value. Each new value can end a decline from that peak, giving a linear scan.',
              lambda s: max([0] + [x - y for x, y in combinations(s, 2)]), """
              long long peak = samples.front(), best = 0;
              for (long long value : samples) {
                  best = std::max(best, peak - value);
                  peak = std::max(peak, value);
              }
              return best;""", level=0),
        Query('Longest Plateau in', 'Return the greatest number of consecutive samples with an identical value.',
              'Count the length of the current block since the most recent change.',
              'At each change, a new plateau starts with length one. Track the longest block including the final one.',
              lambda s: max(len(w) for w in segments(s) if len(set(w)) == 1), """
              int longest = 1, run = 1;
              for (int i = 1; i < n; ++i) {
                  if (samples[i] == samples[i - 1]) {
                      ++run;
                  } else {
                      run = 1;
                  }
                  longest = std::max(longest, run);
              }
              return longest;""", level=0),
        Query('Alternating Moves in', 'Find the longest contiguous run in which consecutive changes are nonzero and alternate sign. A single sample has length one.',
              'Store the sign of the last move. A repeated direction can still start a fresh two-sample run.',
              'A tie resets to length one. An opposite sign extends the run and a repeated sign restarts with the last two samples.',
              lambda s: max(len(w) for w in segments(s) if all(a != b for a, b in zip(w, w[1:]))
                            and all((a - b) * (b - c) < 0 for a, b, c in zip(w, w[1:], w[2:]))), """
              int sign = 0, run = 1, longest = 1;
              for (int i = 1; i < n; ++i) {
                  const int next = (samples[i] > samples[i - 1]) - (samples[i] < samples[i - 1]);
                  if (next == 0) {
                      run = 1;
                  } else {
                      run = next == -sign ? run + 1 : 2;
                  }
                  sign = next;
                  longest = std::max(longest, run);
              }
              return longest;"""),
        Query('Halfway Point of', 'Return the first zero-based index at which the inclusive prefix sum reaches at least half of the total. If the total is zero, return zero.',
              'Compare twice the running sum against the final sum.',
              'The prefix is nondecreasing because all samples are nonnegative. Stop at the first crossing, including a crossing at index zero.',
              lambda s: next(i for i, v in enumerate(accumulate(s)) if v * 2 >= sum(s)), """
              const long long total = std::accumulate(samples.begin(), samples.end(), 0LL);
              long long prefix = 0;
              for (int i = 0; i < n; ++i) {
                  prefix += samples[i];
                  if (prefix * 2 >= total) {
                      return i;
                  }
              }
              return n - 1;""", level=0),
    ]
    yield [
        Query('Budgeted Run of', 'Find the longest contiguous run with sum at most budget. Return zero if every sample exceeds the budget.',
              'Use nonnegative samples to move a left boundary in one direction.',
              'Add each new reading and evict readings from the left until the sum fits. Each reading enters and leaves at most once, so the scan is linear.',
              lambda s, b: max([0] + [len(w) for w in segments(s) if sum(w) <= b]), """
              int left = 0, best = 0;
              long long sum = 0;
              for (int right = 0; right < n; ++right) {
                  sum += samples[right];
                  while (sum > budget) {
                      sum -= samples[left++];
                  }
                  best = std::max(best, right - left + 1);
              }
              return best;""", 'budget'),
        Query('Strongest Block of', 'Return the maximum sum of exactly width consecutive samples.',
              'Update a block sum by adding one reading and removing one.',
              'The first width readings form a full block. Slide it one event at a time, preserving the sum in O(1) work per event.',
              lambda s, k: max(map(sum, windows(s, k))), """
              long long sum = std::accumulate(samples.begin(), samples.begin() + width, 0LL);
              long long best = sum;
              for (int i = width; i < n; ++i) {
                  sum += samples[i] - samples[i - width];
                  best = std::max(best, sum);
              }
              return best;""", 'width'),
        Query('Target Crossings in', 'Return the minimum length of a contiguous run whose sum is at least target. Return zero if there is no such run.',
              'Shrink a valid interval until the next removal would break it.',
              'All samples are nonnegative. For each right endpoint, remove readings while the sum still reaches the target and record the shortest successful length.',
              lambda s, t: min([len(w) for w in segments(s) if sum(w) >= t], default=0), """
              int left = 0, best = n + 1;
              long long sum = 0;
              for (int right = 0; right < n; ++right) {
                  sum += samples[right];
                  while (sum >= target) {
                      best = std::min(best, right - left + 1);
                      sum -= samples[left++];
                  }
              }
              return best == n + 1 ? 0 : best;""", 'target'),
        Query('Gaps Between Peaks in', 'Consider all contiguous blocks of exactly width samples. Return the difference between the largest and smallest block sums.',
              'Update both extrema on every complete block.',
              'Slide the window by subtracting its oldest sample and adding the incoming one. The largest and smallest rolling totals determine the range.',
              lambda s, k: max(map(sum, windows(s, k))) - min(map(sum, windows(s, k))), """
              long long total = std::accumulate(samples.begin(), samples.begin() + width, 0LL);
              long long low = total, high = total;
              for (int i = width; i < n; ++i) {
                  total += samples[i] - samples[i - width];
                  low = std::min(low, total);
                  high = std::max(high, total);
              }
              return high - low;""", 'width'),
        Query('Wrapped Peak of', 'Treat the measured samples as a cycle. Return the largest sum of exactly width consecutive samples, allowing a block to wrap from the end to the beginning. Perform the measurement step only once.',
              'Use modulo indexing on the reconstructed sequence.',
              'Start with the first width samples and slide through the other n − 1 starting locations. Modulo indexing supplies any sample past the end in constant time.',
              lambda s, k: max(map(sum, windows(s + s[:-1], k))), """
              long long sum = std::accumulate(samples.begin(), samples.begin() + width, 0LL);
              long long best = sum;
              for (int start = 1; start < n; ++start) {
                  sum += samples[(start + width - 1) % n] - samples[start - 1];
                  best = std::max(best, sum);
              }
              return best;""", 'width'),
    ]
    yield [
        Query('Equal Pairs in', 'Count the index pairs i < j whose sample values are equal.',
              'At a new occurrence, each previous occurrence contributes one additional pair.',
              'A frequency table counts previous matches before inserting the current value. Each pair is charged to its later endpoint exactly once.',
              lambda s: sum(x == y for x, y in combinations(s, 2)), """
              std::map<long long, int> seen;
              long long pairs = 0;
              for (long long value : samples) {
                  pairs += seen[value];
                  ++seen[value];
              }
              return pairs;"""),
        Query('Smallest Cluster in', 'Select exactly width samples at distinct indices. They may be nonconsecutive. Return the minimum possible difference between the largest and smallest selected values.',
              'Consider the samples in sorted order.',
              'Any interval containing width values also contains a consecutive group of width values in sorted order. Scan such groups after an O(n log n) sort.',
              lambda s, k: min(max(w) - min(w) for w in combinations(s, k)), """
              std::sort(samples.begin(), samples.end());
              long long best = samples.back() - samples.front();
              for (int i = width - 1; i < n; ++i) {
                  best = std::min(best, samples[i] - samples[i - width + 1]);
              }
              return best;""", 'width'),
        Query('Median Adjustment for', 'Each unit of increase or decrease costs one. Return the minimum total cost of making every sample equal to one common integer.',
              'Try a median as the common value.',
              'Moving the target toward a median reduces or preserves total absolute distance by balancing the counts on either side. Sort and sum distances to the middle element.',
              lambda s: min(sum(abs(x - pivot) for x in s) for pivot in s), """
              std::sort(samples.begin(), samples.end());
              const long long median = samples[n / 2];
              long long cost = 0;
              for (long long value : samples) {
                  cost += std::abs(value - median);
              }
              return cost;"""),
        Query('Pairwise Dispersion of', 'Sum the absolute difference over every unordered pair of distinct sample indices.',
              'Sort the samples and group pair contributions by their larger endpoint.',
              'After sorting, the contribution at index i is i times its value minus the sum of all earlier values. A running prefix avoids a quadratic loop.',
              lambda s: sum(abs(a - b) for a, b in combinations(s, 2)), """
              std::sort(samples.begin(), samples.end());
              long long prefix = 0, total = 0;
              for (int i = 0; i < n; ++i) {
                  total += i * samples[i] - prefix;
                  prefix += samples[i];
              }
              return total;"""),
        Query('Affordable Pairs in', 'Count the index pairs i < j with sum at most budget. Two equal values at distinct indices form a valid pair if their sum fits.',
              'Sort, then hold the smallest and largest remaining values at the ends of an interval.',
              'If the extremes fit, the smallest value pairs with every other value inside the interval. Otherwise the largest cannot pair with any remaining value. Eliminate one endpoint each time.',
              lambda s, b: sum(x + y <= b for x, y in combinations(s, 2)), """
              std::sort(samples.begin(), samples.end());
              int left = 0, right = n - 1;
              long long count = 0;
              while (left < right) {
                  if (samples[left] + samples[right] <= budget) {
                      count += right - left;
                      ++left;
                  } else {
                      --right;
                  }
              }
              return count;""", 'budget'),
    ]
    yield [
        Query('Nonadjacent Capture of', 'Choose any sample indices with no two consecutive and return the maximum sum of the chosen readings. The empty selection is allowed.',
              'At the current index, compare skipping it with taking it after skipping its predecessor.',
              'Maintain the best sums for the two preceding prefixes. Taking the current reading extends the older prefix. Skipping it preserves the more recent optimum.',
              independent_sum, """
              long long previous = 0, best = 0;
              for (long long value : samples) {
                  const long long next = std::max(best, previous + value);
                  previous = best;
                  best = next;
              }
              return best;"""),
        Query('Ordered Growth in', 'Return the length of a longest strictly increasing subsequence. You may skip samples, but must preserve their original order.',
              'For each subsequence length, retain the smallest possible final value.',
              'Use lower_bound to locate the first tail greater than or equal to the new value. Replace that tail or extend the list. Equal readings cannot increase the length. This takes O(n log n) time.',
              rising_subsequence, """
              std::vector<long long> tails;
              for (long long value : samples) {
                  auto it = std::lower_bound(tails.begin(), tails.end(), value);
                  if (it == tails.end()) {
                      tails.push_back(value);
                  } else {
                      *it = value;
                  }
              }
              return tails.size();""", level=2),
        Query('Repeat-Free Stretch of', 'Return the length of the longest contiguous stretch containing no repeated reading.',
              'Remember the last occurrence of every reading and move the left boundary only forward.',
              'Maintain the earliest possible start of a duplicate-free suffix. A repeat pushes the start past its previous occurrence if that occurrence is still inside. A map gives O(n log n) time.',
              lambda s: max(len(w) for w in segments(s) if len(w) == len(set(w))), """
              std::map<long long, int> nextStart;
              int left = 0, best = 0;
              for (int i = 0; i < n; ++i) {
                  left = std::max(left, nextStart[samples[i]]);
                  nextStart[samples[i]] = i + 1;
                  best = std::max(best, i - left + 1);
              }
              return best;"""),
        Query('Overtake Delays in', 'For each sample, find the first strictly larger sample to its right. Its delay is the difference in indices, or zero if none exists. Return the sum of delays.',
              'Keep unresolved indices in a stack ordered by nonincreasing reading.',
              'A new reading resolves every smaller reading on top of the stack. These are their first possible larger successors. Each index is pushed once and popped at most once.',
              lambda s: sum(next((j - i for j in range(i + 1, len(s)) if s[j] > x), 0) for i, x in enumerate(s)), """
              std::vector<int> pending;
              long long total = 0;
              for (int i = 0; i < n; ++i) {
                  while (!pending.empty() && samples[pending.back()] < samples[i]) {
                      total += i - pending.back();
                      pending.pop_back();
                  }
                  pending.push_back(i);
              }
              return total;""", level=2),
        Query('Exact-Total Runs in', 'Count the nonempty contiguous segments whose sum equals budget. Include overlapping segments and distinct segments with equal values.',
              'Subtract budget from the current prefix sum and count earlier occurrences of that difference.',
              'Seed the prefix frequency table with the empty prefix. Look up the required earlier prefix before recording the new one. This order excludes empty segments even for zero budget.',
              lambda s, b: sum(sum(w) == b for w in segments(s)), """
              std::map<long long, int> seen;
              seen[0] = 1;
              long long prefix = 0, count = 0;
              for (long long value : samples) {
                  prefix += value;
                  count += seen[prefix - budget];
                  ++seen[prefix];
              }
              return count;""", 'budget', 2),
    ]
    yield [
        Query('Balanced Batches of', 'Divide the readings into at most groups nonempty contiguous batches. Minimize and return the largest batch sum.',
              'Test a proposed maximum by packing each batch greedily, then search for the least feasible maximum.',
              'For a fixed cap, each greedy batch covers the longest prefix that fits. Because all values are nonnegative, this uses the fewest batches. Feasibility is monotone in the cap, so binary search from the maximum reading to the full sum.',
              partition_bound, """
              long long low = *std::max_element(samples.begin(), samples.end());
              long long high = std::accumulate(samples.begin(), samples.end(), 0LL);
              while (low < high) {
                  const long long cap = low + (high - low) / 2;
                  int used = 1;
                  long long load = 0;
                  for (long long value : samples) {
                      if (load + value > cap) {
                          ++used;
                          load = 0;
                      }
                      load += value;
                  }
                  if (used <= groups) {
                      high = cap;
                  } else {
                      low = cap + 1;
                  }
              }
              return low;""", 'groups', 2),
        Query('Rolling Highs in', 'Sum the maximum value of each contiguous window of exactly width samples.',
              'Store candidate indices in a deque. Keep larger readings ahead of smaller ones.',
              'Discard expired indices from the front. A new reading dominates smaller or equal earlier candidates, which can be removed from the back. Each index enters and leaves at most once.',
              lambda s, k: sum(max(w) for w in windows(s, k)), """
              std::deque<int> candidates;
              long long total = 0;
              for (int i = 0; i < n; ++i) {
                  while (!candidates.empty() && candidates.front() <= i - width) {
                      candidates.pop_front();
                  }
                  while (!candidates.empty() && samples[candidates.back()] <= samples[i]) {
                      candidates.pop_back();
                  }
                  candidates.push_back(i);
                  if (i + 1 >= width) {
                      total += samples[candidates.front()];
                  }
              }
              return total;""", 'width', 2),
        Query('Stable Band of', 'Return the length of the longest contiguous stretch where the maximum reading minus the minimum reading is at most tolerance.',
              'Maintain a multiset of the readings between two moving endpoints.',
              'Insert each new reading and remove the oldest until the two extremes fit. Removing a single occurrence preserves duplicates. The monotone endpoints and ordered multiset give an O(n log n) scan.',
              lambda s, t: max(len(w) for w in segments(s) if max(w) - min(w) <= t), """
              std::multiset<long long> active;
              int left = 0, best = 0;
              for (int i = 0; i < n; ++i) {
                  active.insert(samples[i]);
                  while (*active.rbegin() - *active.begin() > tolerance) {
                      active.erase(active.find(samples[left++]));
                  }
                  best = std::max(best, i - left + 1);
              }
              return best;""", 'tolerance', 2),
        Query('Full Coverage of', 'Return the minimum length of a contiguous segment that contains every distinct reading found in the full trace.',
              'Find the number of required values, then track how many have positive frequency inside the current window.',
              'Each time the window covers every reading, shrink it until one frequency disappears. Record the smallest covering length. Every reading enters and leaves at most once.',
              lambda s: min(len(w) for w in segments(s) if set(w) == set(s)), """
              const std::set<long long> required(samples.begin(), samples.end());
              std::map<long long, int> freq;
              int left = 0, best = n;
              for (int i = 0; i < n; ++i) {
                  ++freq[samples[i]];
                  while (freq.size() == required.size()) {
                      best = std::min(best, i - left + 1);
                      const long long old = samples[left++];
                      if (--freq[old] == 0) {
                          freq.erase(old);
                      }
                  }
              }
              return best;""", level=2),
        Query('Sustained Floor of', 'For any nonempty contiguous interval, multiply its length by its minimum sample. Return the greatest such product.',
              'For each possible minimum, look for the widest consecutive span in which no reading falls below it.',
              'A stack holds indices in increasing order of height. Popping a height reveals its left boundary, and the current index supplies the exclusive right boundary. A final zero closes all positive spans.',
              lambda s: max(min(w) * len(w) for w in segments(s)), """
              std::vector<int> stack;
              long long best = 0;
              for (int i = 0; i <= n; ++i) {
                  const long long height = i == n ? 0 : samples[i];
                  while (!stack.empty() && samples[stack.back()] >= height) {
                      const long long floor = samples[stack.back()];
                      stack.pop_back();
                      const int left = stack.empty() ? 0 : stack.back() + 1;
                      best = std::max(best, floor * (i - left));
                  }
                  if (i < n) {
                      stack.push_back(i);
                  }
              }
              return best;""", level=2),
    ]


def drawdowns(pnl):
    equity = [0, *accumulate(pnl)]
    return [max(equity[:i + 1]) - equity[i] for i in range(1, len(equity))]


def gross_exposure(account, change):
    positions = Counter()
    for key, size in zip(account, change):
        positions[key] += size
        yield sum(map(abs, positions.values()))


def margin_deficit(margin, flow):
    reserve = 0
    for posted, cost in zip(margin, flow):
        reserve += posted
        yield max(0, cost - reserve)
        reserve = max(0, reserve - cost)


def worst_client(account, change):
    positions = Counter()
    for key, delta in zip(account, change):
        positions[key] += delta
        yield max(map(abs, positions.values()))


def risk():
    topic = 'Risk'
    yield Trace('Open Inventory', topic, 'fills:signed',
                'A hedging desk starts flat. Each signed fill adds to the position. Sample the absolute position after processing each fill, including any fill that crosses zero.',
                'Keep the position signed between events and take its magnitude only when recording a sample.',
                lambda fills: map(abs, accumulate(fills)),
                'long long position = 0;', """
                position += fills[i];
                samples.push_back(std::abs(position));""")
    yield Trace('Equity Drawdowns', topic, 'pnl:signed',
                'An account starts with equity zero. Add pnl[i] to equity at each close. Record the gap between the highest equity reached so far, including the starting balance, and current equity.',
                'Compare each cumulative balance with its historical peak.',
                drawdowns, 'long long equity = 0, peak = 0;', """
                equity += pnl[i];
                peak = std::max(peak, equity);
                samples.push_back(peak - equity);""")
    yield Trace('Gross Client Exposure', topic, 'client:id change:signed',
                'Each client starts flat. An event adds change[i] to that client’s signed position. Record the sum of absolute positions over all clients after the event. Opposing positions in different accounts cannot offset each other.',
                'Only one term of the gross exposure changes per update.',
                gross_exposure, """
                std::map<long long, long long> positions;
                long long gross = 0;""", """
                long long& position = positions[client[i]];
                gross -= std::abs(position);
                position += change[i];
                gross += std::abs(position);
                samples.push_back(gross);""", 1)
    yield Trace('Collateral Shortfalls', topic, 'posted:amount due:amount',
                'A clearing account starts empty. At each step, add posted[i], then pay as much of due[i] as possible. Record the unpaid part of this bill. Excess cash carries forward and unpaid charges are settled externally before the next event.',
                'Track the nonnegative cash reserve separately from the unpaid amount.',
                margin_deficit, 'long long reserve = 0;', """
                reserve += posted[i];
                const long long paid = std::min(reserve, due[i]);
                reserve -= paid;
                samples.push_back(due[i] - paid);""")
    yield Trace('Dominant Client Risk', topic, 'client:id change:signed',
                'Clients have independent signed positions, all initially zero. Each update adds change[i] to the specified client. Sample the largest absolute position across all clients after every update, even if the previous leader has reduced its position.',
                'Use a multiset so that replacing one exposure leaves other equal exposures intact.',
                worst_client, """
                std::map<long long, long long> positions;
                std::multiset<long long> exposure;""", """
                long long& position = positions[client[i]];
                if (position != 0) {
                    exposure.erase(exposure.find(std::abs(position)));
                }
                position += change[i];
                if (position != 0) {
                    exposure.insert(std::abs(position));
                }
                samples.push_back(exposure.empty() ? 0LL : *exposure.rbegin());""", 1)
    yield Trace('Four-Day Loss Reserves', topic, 'pnl:signed',
                'A desk reserves cash for each losing day independently. Sample the total absolute losses over the latest four days including today, using all available days during start-up. Gains do not offset losses.',
                'A losing day enters the reserve once and expires four days later.',
                lambda pnl: [sum(-x for x in pnl[max(i - 3, 0):i + 1] if x < 0) for i in range(len(pnl))],
                'long long reserve = 0;', """
                reserve += std::max(0LL, -pnl[i]);
                if (i >= 4) {
                    reserve -= std::max(0LL, -pnl[i - 4]);
                }
                samples.push_back(reserve);""")
    yield Trace('Residual Hedge Risk', topic, 'delta:signed lot:positive',
                'Each snapshot is an independent hedge request. One whole contract offsets lot[i] units of exposure. You can buy or sell any whole number of contracts, including zero. Sample the smallest absolute residual possible for delta[i].',
                'Compare the two whole contract counts adjacent to the exact hedge.',
                lambda delta, lot: [min(x % size, (-x) % size) for x, size in zip(delta, lot)], '', """
                const long long remainder = std::abs(delta[i]) % lot[i];
                samples.push_back(std::min(remainder, lot[i] - remainder));""")
    yield Trace('Concentration Excess', topic, 'weight:amount',
                'A portfolio is built one holding at a time. The desk permits the largest holding to be at most 25% of total portfolio value. After each addition, sample four times the largest holding minus portfolio value, floored at zero. Inputs are holding values in dollars.',
                'Keep the largest holding and portfolio value so the test can use integer arithmetic.',
                lambda weight: [max(0, 4 * max(weight[:i]) - sum(weight[:i])) for i in range(1, len(weight) + 1)],
                'long long portfolio = 0, largest = 0;', """
                portfolio += weight[i];
                largest = std::max(largest, weight[i]);
                samples.push_back(std::max(0LL, 4 * largest - portfolio));""")


def smooth_jitter(latency):
    estimate = latency[0]
    for measurement in latency:
        yield abs(measurement - estimate)
        estimate = (estimate * 3 + measurement) // 4


def arena_padding(size, alignment):
    end = 0
    for length, step in zip(size, alignment):
        aligned = (end + step - 1) // step * step
        yield aligned - end
        end = aligned + length


def page_reuse(address):
    last = {}
    for i, byte in enumerate(address):
        page = byte // 4096
        yield i - last.get(page, i)
        last[page] = i


def performance():
    topic = 'Performance'
    yield Trace('Page Footprints', topic, 'offset:address size:positive',
                'Each independent request reads size[i] consecutive bytes beginning at offset[i]. The first memory page starts at byte zero. Sample the number of distinct 4,096-byte pages touched by the request.',
                'Work with the last included byte so an exact endpoint on a boundary is handled correctly.',
                lambda offset, size: [(start % 4096 + length + 4095) // 4096 for start, length in zip(offset, size)], '', """
                const long long first = offset[i] / 4096;
                const long long last = (offset[i] + size[i] - 1) / 4096;
                samples.push_back(last - first + 1);""")
    yield Trace('Arena Alignment Waste', topic, 'size:positive alignment:align',
                'A bump allocator starts at byte zero. Place each size[i]-byte object at the first free address divisible by alignment[i]. Record the number of padding bytes skipped immediately before each object. Objects are never freed.',
                'Round the end of the previous object up to the next valid start address.',
                arena_padding, 'long long end = 0;', """
                const long long padding = (alignment[i] - end % alignment[i]) % alignment[i];
                end += padding + size[i];
                samples.push_back(padding);""")
    yield Trace('SIMD Lane Waste', topic, 'elements:positive lanes:align',
                'Each independent kernel invocation processes elements[i] items in groups of lanes[i]. The last group is masked if incomplete. Record the number of inactive lanes in that invocation.',
                'A full final group has zero unused lanes.',
                lambda elements, lanes: [(-x) % width for x, width in zip(elements, lanes)], '', """
                const long long groups = (elements[i] + lanes[i] - 1) / lanes[i];
                samples.push_back(groups * lanes[i] - elements[i]);""")
    yield Trace('Latency Forecast Error', topic, 'latency:amount',
                'Initialize a latency forecast to the first observed latency. At each event, record the absolute prediction error before updating the forecast to floor((3 × old forecast + current latency) / 4).',
                'The forecast used for an observation depends only on the preceding state, except at initialization.',
                smooth_jitter, 'long long estimate = latency.front();', """
                samples.push_back(std::abs(latency[i] - estimate));
                estimate = (3 * estimate + latency[i]) / 4;""")
    yield Trace('Page Return Distances', topic, 'address:address',
                'A profiler receives byte addresses with 4,096-byte pages starting from address zero. On a revisit to a page, sample the difference between the current index and the previous visit index for that page. Record zero on a first visit.',
                'Index the last occurrence map by page number rather than by raw address.',
                page_reuse, 'std::map<long long, int> previous;', """
                const long long page = address[i] / 4096;
                auto found = previous.find(page);
                samples.push_back(found == previous.end() ? 0 : i - found->second);
                previous[page] = i;""", 1)
    yield Trace('Counter Wrap Deltas', topic, 'counter:counter',
                'A 16-bit cycle counter starts at zero. Between consecutive snapshots it advances by at most 65,535 cycles. Record each interval’s actual cycle count including the first interval. The counter wraps back to zero after 65,535.',
                'Compute the nonnegative modular difference from the preceding reading.',
                lambda counter: [(current - old) % 65536 for old, current in zip([0] + counter, counter)],
                'long long previous = 0;', """
                samples.push_back((counter[i] - previous + 65536) % 65536);
                previous = counter[i];""")
    yield Trace('Pipeline Bubble Counts', topic, 'ready:time cycles:positive',
                'A single nonpreemptive pipeline is available at tick zero. Jobs start in input order as soon as both the job and pipeline are ready. Each occupies cycles[i] ticks. Record the idle ticks immediately before each job, including idle time before the first job.',
                'Maintain the earliest tick at which the pipeline becomes free.',
                pipeline_gaps,
                'long long available = 0;', """
                const long long start = std::max(available, ready[i]);
                samples.push_back(start - available);
                available = start + cycles[i];""")
    yield Trace('Buffer Growth Copies', topic, 'appended:amount',
                'A growable byte buffer starts empty with capacity one byte. For each append, double capacity until the new bytes fit. If any growth was needed, copy the previously stored data exactly once into the new allocation. Sample bytes copied during each event, excluding newly appended bytes.',
                'Check the required size before making any capacity changes.',
                growth_copies, 'long long size = 0, capacity = 1;', """
                const long long needed = size + appended[i];
                samples.push_back(needed > capacity ? size : 0LL);
                while (capacity < needed) {
                    capacity *= 2;
                }
                size = needed;""", 1)


def pipeline_gaps(ready, cycles):
    finish = 0
    for arrival, duration in zip(ready, cycles):
        yield max(0, arrival - finish)
        finish = max(arrival, finish) + duration


def growth_copies(appended):
    size = 0
    for inc in appended:
        capacity = 1 << (max(1, size) - 1).bit_length()
        yield size if size + inc > capacity else 0
        size += inc


def reorder_holes(sequence):
    observed = set()
    for number in sequence:
        observed.add(number)
        yield max(observed) - len(observed)


def ready_runs(sequence):
    observed = set()
    next_expected = 1
    for number in sequence:
        observed.add(number)
        before = next_expected
        while next_expected in observed:
            next_expected += 1
        yield next_expected - before


def backoff(success):
    streak = 0
    for flag in success:
        streak = 0 if flag else streak + 1
        yield 0 if flag else min(1 << (streak - 1), 64)


def communications():
    topic = 'Networking'
    yield Trace('Wire Byte Counts', topic, 'payload:positive mtu:positive',
                'Each logical message is split into the fewest possible frames, each with at most mtu[i] payload bytes. Every frame adds 24 bytes of overhead outside this limit. Sample the total wire bytes for each message.',
                'Round the frame count up and include overhead for the last partial frame.',
                lambda payload, mtu: [data + 24 * (1 + (data - 1) // limit) for data, limit in zip(payload, mtu)], '', """
                const long long frames = (payload[i] + mtu[i] - 1) / mtu[i];
                samples.push_back(payload[i] + 24 * frames);""")
    yield Trace('Decoder Residues', topic, 'received:amount',
                'An initially empty decoder receives received[i] additional bytes and emits as many complete 48-byte records as possible. Sample the number of bytes left in the decoder after each event.',
                'A partial record can span any number of consecutive reads.',
                lambda received: [x % 48 for x in accumulate(received)], 'long long remaining = 0;', """
                remaining = (remaining + received[i]) % 48;
                samples.push_back(remaining);""")
    yield Trace('Missing Sequence Counts', topic, 'sequence:id',
                'Sequence numbers begin at one. Packets can arrive out of order and can be duplicated. After every arrival, count the sequence numbers from one through the highest number observed so far that have never arrived. Record this count.',
                'The response depends on the highest observed sequence number and the number of distinct arrivals.',
                reorder_holes, """
                std::set<long long> observed;
                long long largest = 0;""", """
                largest = std::max(largest, sequence[i]);
                observed.insert(sequence[i]);
                samples.push_back(largest - static_cast<long long>(observed.size()));""", 1)
    yield Trace('In-Order Releases', topic, 'sequence:id',
                'An empty reorder buffer receives sequence numbers starting at one in arbitrary order. Immediately release the longest available consecutive run beginning at the next expected number. Ignore duplicates, including packets already released. Sample the number released by each arrival.',
                'Keep a cursor for the next required number and store early arrivals in a set.',
                ready_runs, """
                long long nextExpected = 1;
                std::set<long long> buffer;""", """
                if (sequence[i] >= nextExpected) {
                    buffer.insert(sequence[i]);
                }
                const long long before = nextExpected;
                while (buffer.erase(nextExpected) != 0) {
                    ++nextExpected;
                }
                samples.push_back(nextExpected - before);""", 1)
    yield Trace('Retry Backoff', topic, 'success:flag',
                'Each attempt either succeeds (1) or fails (0). Sample the retry delay assigned after the attempt. A first failure sets the delay to one millisecond. Each further consecutive failure doubles the delay up to 64 ms. Success clears it to zero.',
                'Use the current delay as the complete backoff state, including the reset value.',
                backoff, 'long long delay = 0;', """
                if (success[i]) {
                    delay = 0;
                } else {
                    delay = std::min(64LL, std::max(1LL, delay * 2));
                }
                samples.push_back(delay);""")
    yield Trace('Packet Delay Variation', topic, 'sent:time delay:amount',
                'Packets are listed in send order. The receive timestamp of packet i is sent[i] + delay[i]. Record how far the packet arrives behind the latest receive timestamp among packets sent earlier. If its timestamp is at least that latest timestamp, record zero. The first sample is zero.',
                'Compare the current timestamp with the running maximum of earlier receive times.',
                arrival_skew, 'long long latest = 0;', """
                const long long arrival = sent[i] + delay[i];
                samples.push_back(std::max(0LL, latest - arrival));
                latest = std::max(latest, arrival);""")
    yield Trace('Token Bucket Deficits', topic, 'elapsed:amount requested:amount',
                'A packet shaper starts with 64 tokens, its maximum capacity. Before each request it earns one token per elapsed tick, discarding overflow. It grants up to requested[i] tokens and consumes each granted token. Sample the number of requested tokens it cannot grant.',
                'Refill before spending and apply the capacity ceiling before computing the deficit.',
                token_deficit, 'long long tokens = 64;', """
                tokens = std::min(64LL, tokens + elapsed[i]);
                const long long granted = std::min(tokens, requested[i]);
                tokens -= granted;
                samples.push_back(requested[i] - granted);""")
    yield Trace('Stream Reassembly Batches', topic, 'channel:id bytes:amount',
                'Each channel carries 32-byte records and starts with no residual bytes. At each event, add bytes[i] on the specified channel, emit every complete record on it, and carry its remaining bytes forward. Record the number of records emitted during that event.',
                'Each channel needs its own partial-record counter.',
                channel_records, 'std::map<long long, long long> partial;', """
                long long& pending = partial[channel[i]];
                pending += bytes[i];
                samples.push_back(pending / 32);
                pending %= 32;""", 1)


def arrival_skew(sent, delay):
    arrivals = [when + transit for when, transit in zip(sent, delay)]
    return [max(arrivals[:i + 1]) - arrival for i, arrival in enumerate(arrivals)]


def token_deficit(elapsed, requested):
    tokens = 64
    for ticks, count in zip(elapsed, requested):
        available = min(64, tokens + ticks)
        yield max(0, count - available)
        tokens = max(0, available - count)


def channel_records(channel, sizes):
    total = Counter()
    for stream, size in zip(channel, sizes):
        before = total[stream] // 32
        total[stream] += size
        yield total[stream] // 32 - before


def worker_delays(arrivals, durations):
    available = [0, 0, 0]
    for when, length in zip(arrivals, durations):
        start = max(min(available), when)
        yield start - when
        available[available.index(min(available))] = start + length


def locked_time(locks, durations):
    ends = Counter()
    for i, (lock, length) in enumerate(zip(locks, durations)):
        begin = max(i, ends[lock])
        ends[lock] = begin + length
        yield begin - i


def barrier_cost(left, right):
    for a, b in zip(left, right):
        yield 2 * max(a, b) - (a + b)


def outstanding_work(at, duration):
    end = []
    for t, length in zip(at, duration):
        end.append(t + length)
        yield sum(time > t for time in end)


def completion_fence(shard, duration):
    finish = Counter()
    for key, cost in zip(shard, duration):
        finish[key] += cost
        yield max(finish.values()) - finish[key]


def serial_deadlines(work, deadline):
    return [max(0, completion - target) for completion, target in zip(accumulate(work), deadline)]


def exclusive_readers(writes, duration):
    free_after = 0
    reader_barrier = 0
    for i, (write, cost) in enumerate(zip(writes, duration)):
        begin = max(i, free_after if write else reader_barrier)
        free_after = max(free_after, begin + cost)
        if write:
            reader_barrier = begin + cost
        yield begin - i


def wakeup_lag(intervals, duration):
    finish = 0
    for tick, work in zip(accumulate(intervals), duration):
        finish = max(finish, tick) + work
        yield finish - tick


def concurrency():
    topic = 'Concurrency'
    yield Trace('Three-Worker Waits', topic, 'arrival:time duration:positive',
                'Three idle workers operate a shared FIFO queue. Process jobs in given order, assigning each to the worker that becomes available earliest. No job may start before arrival[i]. A job runs for duration[i] ticks without preemption. Record its waiting time before service.',
                'Track three availability times and always update a minimum entry.',
                worker_delays, 'std::vector<long long> freeAt(3, 0);', """
                auto worker = std::min_element(freeAt.begin(), freeAt.end());
                const long long start = std::max(*worker, arrival[i]);
                samples.push_back(start - arrival[i]);
                *worker = start + duration[i];""", 1)
    yield Trace('Keyed Lock Waits', topic, 'lock:id duration:positive',
                'At tick i, a task requests exclusive ownership of lock[i] for duration[i] ticks. Each lock starts free and serves requests in FIFO order. Distinct locks can run simultaneously. Record how many ticks each request waits before acquiring the lock.',
                'The next free time is independent for each lock ID.',
                locked_time, 'std::map<long long, long long> freeAt;', """
                long long& available = freeAt[lock[i]];
                const long long start = std::max<long long>(available, i);
                samples.push_back(start - i);
                available = start + duration[i];""", 1)
    yield Trace('Barrier Idle Time', topic, 'firstWorker:amount secondWorker:amount',
                'Two parallel workers begin each round together. Their processing times are firstWorker[i] and secondWorker[i] ticks. The next round cannot begin until both workers arrive at a barrier. Sample the total worker-ticks spent waiting at each barrier.',
                'Only the worker that finishes first has idle time.',
                barrier_cost, '', """
                samples.push_back(std::abs(firstWorker[i] - secondWorker[i]));""")
    yield Trace('Active Task Counts', topic, 'arrival:time duration:positive',
                'Every task starts at its arrival timestamp and finishes exactly duration[i] ticks later. Unlimited workers are available. Sample the number of active tasks just after each arrival. Tasks finishing at that instant are already gone, and later input events at the same timestamp have yet to arrive.',
                'Discard expired finish times from the front of a minimum heap.',
                outstanding_work, 'std::priority_queue<long long, std::vector<long long>, std::greater<long long>> ends;', """
                while (!ends.empty() && ends.top() <= arrival[i]) {
                    ends.pop();
                }
                ends.push(arrival[i] + duration[i]);
                samples.push_back(ends.size());""", 1)
    yield Trace('Shard Finish Skew', topic, 'shard:id duration:positive',
                'Each shard has one dedicated worker. Jobs submitted at time zero are appended in input order to their assigned worker’s queue. After each append, compare the latest finish time across all shards with the finish time on the shard just updated. Record the nonnegative difference.',
                'Since durations are positive, the latest finish time never decreases.',
                completion_fence, """
                std::map<long long, long long> finish;
                long long latest = 0;""", """
                long long& end = finish[shard[i]];
                end += duration[i];
                latest = std::max(latest, end);
                samples.push_back(latest - end);""", 1)
    yield Trace('Serial Deadline Misses', topic, 'work:positive deadline:amount',
                'A single worker starts at tick zero and processes jobs in index order without idle time. Job i takes work[i] ticks and has absolute deadline deadline[i]. Record the number of late ticks at completion, or zero for an on-time finish.',
                'Compare the inclusive sum of durations with the absolute deadline.',
                serial_deadlines, 'long long end = 0;', """
                end += work[i];
                samples.push_back(std::max(0LL, end - deadline[i]));""")
    yield Trace('Reader-Writer Delays', topic, 'write:flag duration:positive',
                'Request i arrives at tick i and holds a shared read lock (0) or exclusive write lock (1) for duration[i] ticks. A read waits for all earlier writes. A write waits for all earlier operations. Requests start as soon as allowed, including at another request’s finish tick. Sample each request’s wait.',
                'Separate the latest finish of any request from the latest finish of a writer.',
                exclusive_readers, 'long long lastWrite = 0, lastFinish = 0;', """
                const long long barrier = write[i] ? lastFinish : lastWrite;
                const long long start = std::max<long long>(i, barrier);
                samples.push_back(start - i);
                lastFinish = std::max(lastFinish, start + duration[i]);
                if (write[i]) {
                    lastWrite = start + duration[i];
                }""", 1)
    yield Trace('Event Loop Response Times', topic, 'interval:amount work:positive',
                'A FIFO event loop starts empty at tick zero. Each event arrives interval[i] ticks after the previous arrival, using tick zero as the origin for the first. Processing an event takes work[i] uninterrupted ticks. Measure each event’s response time from arrival to completion.',
                'Elapsed ticks reduce the unfinished work before the new event joins the queue.',
                wakeup_lag, 'long long backlog = 0;', """
                backlog = std::max(0LL, backlog - interval[i]) + work[i];
                samples.push_back(backlog);""")


def lru_evictions(page, cost):
    recent = {}
    for i, (key, price) in enumerate(zip(page, cost)):
        if key not in recent and len(recent) >= 3:
            evicted = min(recent, key=recent.get)
            del recent[evicted]
        yield price if key not in recent else 0
        recent[key] = i


def fifo_evictions(page, size):
    queue = deque()
    for key, weight in zip(page, size):
        if key in [x for x, _ in queue]:
            yield 0
        else:
            yield queue.popleft()[1] if len(queue) == 3 else 0
            queue.append((key, weight))


def stack_bytes(action):
    stack = []
    for size in action:
        if size > 0:
            stack.append(size)
        elif stack:
            stack.pop()
        yield sum(stack)


def fifo_bytes(action):
    queue = deque()
    for size in action:
        if size > 0:
            queue.append(size)
        elif queue:
            queue.popleft()
        yield sum(queue)


def priority_cost(action):
    pending = []
    for event in action:
        if event > 0:
            pending.append(event)
        elif pending:
            pending.remove(max(pending))
        yield max(pending, default=0)


def nearest_id(address):
    for i, current in enumerate(address):
        yield min((abs(x - current) for x in address[:i]), default=0)


def chained_lookup(keys):
    seen = set()
    for key in keys:
        seen.add(key)
        yield sum(existing % 8 == key % 8 for existing in seen)


def recent_range(reading):
    return [max(reading[max(i - 4, 0):i + 1]) - min(reading[max(i - 4, 0):i + 1])
            for i in range(len(reading))]


def data_structures():
    topic = 'Data Structures'
    yield Trace('LRU Miss Penalties', topic, 'page:id cost:positive',
                'An initially empty cache holds three page IDs. Every access makes its page the most recently used. On a miss the page is loaded, evicting the least recently used page if necessary. Record cost[i] for a miss and zero for a hit.',
                'With only three slots, keep the cache as a short list in access order.',
                lru_evictions, 'std::vector<long long> cache;', """
                auto hit = std::find(cache.begin(), cache.end(), page[i]);
                if (hit == cache.end()) {
                    samples.push_back(cost[i]);
                    if (cache.size() == 3) {
                        cache.erase(cache.begin());
                    }
                } else {
                    samples.push_back(0);
                    cache.erase(hit);
                }
                cache.push_back(page[i]);""", 1)
    yield Trace('FIFO Eviction Sizes', topic, 'page:id size:positive',
                'A cache holds at most three pages and starts empty. On a miss, store page[i] with byte size size[i], first evicting the earliest inserted resident if full. Hits leave size and order unchanged. Sample the size evicted on the current access, or zero for no eviction.',
                'The stored size of a page comes from the insertion event. Preserve that size through hits.',
                fifo_evictions, 'std::deque<std::pair<long long, long long>> cache;', """
                const auto hit = std::find_if(cache.begin(), cache.end(),
                    [&](const auto& item) { return item.first == page[i]; });
                long long evicted = 0;
                if (hit == cache.end()) {
                    if (cache.size() == 3) {
                        evicted = cache.front().second;
                        cache.pop_front();
                    }
                    cache.emplace_back(page[i], size[i]);
                }
                samples.push_back(evicted);""", 1)
    yield Trace('Stack Footprints', topic, 'event:signed',
                'A positive event pushes a frame with that many bytes. Any nonpositive event pops the most recent frame, if one exists, regardless of the event’s magnitude. The stack starts empty. Record the total bytes on the stack after each event.',
                'Maintain the total alongside a stack of sizes so popping can subtract the exact released size.',
                stack_bytes, """
                std::vector<long long> frames;
                long long bytes = 0;""", """
                if (event[i] > 0) {
                    frames.push_back(event[i]);
                    bytes += event[i];
                } else if (!frames.empty()) {
                    bytes -= frames.back();
                    frames.pop_back();
                }
                samples.push_back(bytes);""")
    yield Trace('FIFO Queue Bytes', topic, 'event:signed',
                'A positive event appends a message of that many bytes to an initially empty FIFO queue. Any nonpositive event consumes one whole message from the front if possible. Record the total number of bytes left after each event.',
                'The byte count falls by the size of the oldest outstanding message at each successful consume.',
                fifo_bytes, """
                std::deque<long long> pending;
                long long queuedBytes = 0;""", """
                if (event[i] > 0) {
                    pending.push_back(event[i]);
                    queuedBytes += event[i];
                } else if (!pending.empty()) {
                    queuedBytes -= pending.front();
                    pending.pop_front();
                }
                samples.push_back(queuedBytes);""")
    yield Trace('Priority Queue Heads', topic, 'event:signed',
                'Start with an empty work queue. A positive event inserts one job with that priority. A nonpositive event removes one job of highest priority when possible. Equal priorities belong to separate jobs. Sample the highest priority remaining after each event, using zero for an empty queue.',
                'A max heap supports insertion, removal and inspection of the largest remaining priority.',
                priority_cost, 'std::priority_queue<long long> jobs;', """
                if (event[i] > 0) {
                    jobs.push(event[i]);
                } else if (!jobs.empty()) {
                    jobs.pop();
                }
                samples.push_back(jobs.empty() ? 0LL : jobs.top());""", 1)
    yield Trace('Nearest Address Distances', topic, 'address:address',
                'A memory profiler receives byte addresses. Record the minimum absolute difference between the current address and any earlier address. The first observation scores zero. A repeated address also scores zero.',
                'The two neighbors of a lower_bound search in an ordered set are the only candidates needed.',
                nearest_id, 'std::set<long long> seen;', """
                auto next = seen.lower_bound(address[i]);
                long long distance = seen.empty() ? 0LL : 1000000001LL;
                if (next != seen.end()) {
                    distance = std::min(distance, *next - address[i]);
                }
                if (next != seen.begin()) {
                    distance = std::min(distance, address[i] - *std::prev(next));
                }
                samples.push_back(distance);
                seen.insert(address[i]);""", 1)
    yield Trace('Hash Chain Lengths', topic, 'key:amount',
                'A hash set starts empty and has eight buckets with separate chaining. Insert key[i] into bucket key[i] modulo eight unless already present. Sample the number of distinct keys in that bucket after this operation.',
                'A repeated key leaves its bucket length unchanged.',
                chained_lookup, 'std::vector<std::set<long long>> buckets(8);', """
                auto& bucket = buckets[key[i] % 8];
                bucket.insert(key[i]);
                samples.push_back(bucket.size());""", 1)
    yield Trace('Five-Event Ranges', topic, 'reading:signed',
                'A telemetry ring retains the latest five readings including the newest one. Before it fills, use all available readings. Sample the difference between the maximum and minimum retained reading on every arrival.',
                'At most five elements influence the current reading, so a short scan is sufficient.',
                recent_range, '', """
                auto first = reading.begin() + std::max(0, i - 4);
                auto last = reading.begin() + i + 1;
                const auto bounds = std::minmax_element(first, last);
                samples.push_back(*bounds.second - *bounds.first);""")


def operating_loss(energy, delivery):
    reserve = 10
    for supply, units in zip(energy, delivery):
        reserve += supply
        ordered = 3 * units
        if reserve >= ordered:
            reserve -= ordered
            yield 0
        else:
            yield ordered - reserve


def alert_age(event):
    last = {}
    for i, code in enumerate(event):
        if code > 0:
            last.setdefault(code, i)
        elif code < 0:
            last.pop(-code, None)
        yield i - min(last.values(), default=i)


def hot_standby(primary, secondary):
    use_backup = False
    for latency, other in zip(primary, secondary):
        if use_backup:
            if latency + 3 <= other:
                use_backup = False
        elif other + 3 <= latency:
            use_backup = True
        yield other if use_backup else latency


def replica_lag(primary, copied):
    issued = acknowledged = 0
    for writes, capacity in zip(primary, copied):
        issued += writes
        acknowledged = min(issued, acknowledged + capacity)
        yield issued - acknowledged


def stale_age(timestamps, good):
    last = 0
    for tick, success in zip(timestamps, good):
        if success:
            last = tick
        yield tick - last


def checkpoint_replay(flush, work):
    buffered = []
    for commit, units in zip(flush, work):
        buffered.append(units)
        if commit:
            buffered.clear()
        yield sum(buffered)


def circuit_penalty(failure, requests):
    consecutive = 0
    for i, (bad, cost) in enumerate(zip(failure, requests)):
        if consecutive == 2:
            yield cost
            consecutive = 0
        else:
            yield 0
            consecutive = consecutive + 1 if bad else 0


def rack_load(server, requests):
    counts = [0] * 4
    for rack, work in zip(server, requests):
        counts[rack % 4] += work
        yield max(counts) - min(counts)


def reliability():
    topic = 'Reliability'
    yield Trace('Power Reserve Gaps', topic, 'supply:amount units:amount',
                'An uninterruptible power supply starts with ten units of energy. At each event add supply[i], then consider a job requiring three energy units per requested unit of work. If the job fits, run it and deduct the full cost. Otherwise reject the entire job. Record the additional energy needed for a rejected job, or zero if accepted.',
                'Only accepted jobs draw power. Compute the shortfall before deducting anything.',
                operating_loss, 'long long reserve = 10;', """
                reserve += supply[i];
                const long long required = 3 * units[i];
                samples.push_back(std::max(0LL, required - reserve));
                if (required <= reserve) {
                    reserve -= required;
                }""")
    yield Trace('Oldest Incident Age', topic, 'event:status',
                'At tick i, a positive event opens an incident with that ID if it is not already open. A negative event closes the corresponding positive ID if open. Zero is a heartbeat. After each event, record the age in ticks of the oldest open incident, using zero when none are open. Initially all incidents are closed.',
                'Keep an ID-to-start map and an ordered set of opening ticks. Repeated opens must preserve the original tick.',
                alert_age, """
                std::map<long long, int> opened;
                std::set<int> starts;""", """
                if (event[i] > 0) {
                    if (opened.emplace(event[i], i).second) {
                        starts.insert(i);
                    }
                } else if (event[i] < 0) {
                    auto found = opened.find(-event[i]);
                    if (found != opened.end()) {
                        starts.erase(found->second);
                        opened.erase(found);
                    }
                }
                samples.push_back(starts.empty() ? 0 : i - *starts.begin());""", 1)
    yield Trace('Failover Latency', topic, 'primary:amount backup:amount',
                'A service starts on its primary route. Before each request, compare the two supplied latencies and switch to the alternate route only if it is at least three ticks faster than the current route. Stay on the selected route until a later comparison triggers another switch. Sample the chosen latency.',
                'Remember the selected route, including across ties and small improvements.',
                hot_standby, 'bool onBackup = false;', """
                if (onBackup && primary[i] + 3 <= backup[i]) {
                    onBackup = false;
                } else if (!onBackup && backup[i] + 3 <= primary[i]) {
                    onBackup = true;
                }
                samples.push_back(onBackup ? backup[i] : primary[i]);""")
    yield Trace('Replication Backlog', topic, 'writes:amount capacity:amount',
                'An initially synchronized replica receives writes[i] new log records, then copies up to capacity[i] pending records. Unused capacity expires after that step. Record the number of outstanding log records after copying.',
                'The remaining backlog is always nonnegative, even if copying capacity exceeds outstanding work.',
                replica_lag, 'long long backlog = 0;', """
                backlog = std::max(0LL, backlog + writes[i] - capacity[i]);
                samples.push_back(backlog);""")
    yield Trace('Heartbeat Staleness', topic, 'timestamp:time healthy:flag',
                'A health monitor starts with a successful heartbeat at tick zero. At timestamp[i] it receives a success (1) or a failure (0). Sample the elapsed time since the latest success, including the current event if successful.',
                'A success resets age immediately. Consecutive failures retain the previous success timestamp.',
                stale_age, 'long long lastSuccess = 0;', """
                if (healthy[i]) {
                    lastSuccess = timestamp[i];
                }
                samples.push_back(timestamp[i] - lastSuccess);""")
    yield Trace('Checkpoint Replay Work', topic, 'checkpoint:flag work:amount',
                'Append work[i] units of recovery work to an initially empty redo log. If checkpoint[i] is one, commit all accumulated work including this event and clear the log. Sample the amount of work that would need replay after that event.',
                'A checkpoint clears the whole running total, including work just added.',
                checkpoint_replay, 'long long redo = 0;', """
                redo += work[i];
                if (checkpoint[i]) {
                    redo = 0;
                }
                samples.push_back(redo);""")
    yield Trace('Circuit Breaker Rejections', topic, 'failure:flag volume:positive',
                'In normal mode the service processes each batch. A processed batch with failure[i] = 1 fails, and one with failure[i] = 0 succeeds. Two consecutive processed failures open the circuit for exactly the next batch. Reject that batch without observing its flag, then reset the failure streak. Record the rejected volume at each step, using zero for processed batches. The circuit starts closed.',
                'Distinguish rejected batches from processed failures so a rejected flag cannot extend the streak.',
                circuit_penalty, 'int failures = 0;', """
                if (failures == 2) {
                    samples.push_back(volume[i]);
                    failures = 0;
                } else {
                    samples.push_back(0);
                    failures = failure[i] ? failures + 1 : 0;
                }""", 1)
    yield Trace('Rack Load Imbalance', topic, 'server:id requests:amount',
                'Four racks start empty. Each event adds requests[i] units of work to rack server[i] modulo four. No work finishes during collection. Sample the difference between the busiest and least busy racks after each event, including racks with zero assignments.',
                'Track all four cumulative loads and compare their extremes after each assignment.',
                rack_load, 'std::vector<long long> load(4, 0);', """
                load[server[i] % 4] += requests[i];
                auto range = std::minmax_element(load.begin(), load.end());
                samples.push_back(*range.second - *range.first);""")


def span_distances(reading):
    for i, value in enumerate(reading):
        previous = max((j for j in range(i) if reading[j] > value), default=-1)
        yield i - previous


def integration(velocity):
    position = 0
    speed = 0
    for change in velocity:
        speed += change
        position += speed
        yield abs(position)


def active_segments(start, length):
    last = 0
    for begin, size in zip(start, length):
        end = begin + size
        yield max(0, end - max(begin, last))
        last = max(end, last)


def first_survivor(event):
    counts = Counter()
    for key in event:
        counts[key] += 1
        yield next((x for x in counts if counts[x] == 1), 0)


def binary_carries(size):
    total = 0
    for units in size:
        yield total.bit_count() + units.bit_count() - (total + units).bit_count()
        total += units


def nearest_grid(x, y):
    for a, b in zip(x, y):
        yield abs(a) + abs(b)


def sequence_diffs(counter):
    last = 0
    for current in counter:
        yield (last ^ current).bit_count()
        last = current


def algorithms():
    topic = 'Algorithms'
    yield Trace('Dominance Spans', topic, 'reading:signed',
                'After each new measurement, record the length of the longest suffix ending there whose values are all at most the current reading. The suffix always includes the current measurement.',
                'Find the most recent earlier value strictly greater than the current reading.',
                span_distances, 'std::vector<int> larger;', """
                while (!larger.empty() && reading[larger.back()] <= reading[i]) {
                    larger.pop_back();
                }
                const int previous = larger.empty() ? -1 : larger.back();
                samples.push_back(i - previous);
                larger.push_back(i);""", 1)
    yield Trace('Timing Drift', topic, 'change:drift',
                'A clock starts synchronized with zero rate error. At each tick, add change[i] to its signed rate error, then add the updated rate error to its cumulative time offset. Sample the absolute offset. Keep both internal values signed throughout.',
                'The signed offset is a prefix sum of prefix sums.',
                integration, 'long long rate = 0, offset = 0;', """
                rate += change[i];
                offset += rate;
                samples.push_back(std::abs(offset));""")
    yield Trace('Fresh Interval Coverage', topic, 'start:time length:positive',
                'A monitor receives half-open intervals [start[i], start[i] + length[i]) in nondecreasing start order. For each new interval, record the number of ticks it covers that were never covered by any earlier interval.',
                'Only the rightmost endpoint seen so far can clip a new interval arriving in start order.',
                active_segments, 'long long right = 0;', """
                const long long end = start[i] + length[i];
                const long long fresh = end - std::max(right, start[i]);
                samples.push_back(std::max(0LL, fresh));
                right = std::max(right, end);""")
    yield Trace('Duplicate Backlogs', topic, 'key:id',
                'An append-only buffer stores events by key. The first occurrence of each key is a primary record. Every later occurrence of that same key is a duplicate. Record the number of duplicates currently stored across all keys after each insertion.',
                'Maintain a set of distinct primary keys so the total duplicate count is the prefix length minus the set size.',
                lambda key: [i - len(set(key[:i])) for i in range(1, len(key) + 1)],
                'std::set<long long> primary;', """
                primary.insert(key[i]);
                samples.push_back(i + 1 - static_cast<long long>(primary.size()));""", 1)
    yield Trace('First Unique IDs', topic, 'event:id',
                'After receiving event[i], record the earliest ID in arrival order that has occurred exactly once in the entire prefix. Record zero when no such ID remains.',
                'Queue first occurrences and lazily remove from the front any ID that has since repeated.',
                first_survivor, """
                std::map<long long, int> counts;
                std::deque<long long> candidates;""", """
                if (++counts[event[i]] == 1) {
                    candidates.push_back(event[i]);
                }
                while (!candidates.empty() && counts[candidates.front()] > 1) {
                    candidates.pop_front();
                }
                samples.push_back(candidates.empty() ? 0LL : candidates.front());""", 1)
    yield Trace('Adder Carry Counts', topic, 'units:amount',
                'An unsigned accumulator starts at zero. Add units[i] at each step and record the number of binary bit positions that emit a carry in that addition, including propagated carries. Use enough bits to store the full sum.',
                'Each carry combines two set bits into one bit in the next position. Compare set-bit counts before and after the addition.',
                binary_carries, """
                auto bits = [](long long value) {
                    int count = 0;
                    while (value > 0) {
                        value &= value - 1;
                        ++count;
                    }
                    return count;
                };
                long long accumulator = 0;""", """
                const long long next = accumulator + units[i];
                samples.push_back(bits(accumulator) + bits(units[i]) - bits(next));
                accumulator = next;""", 1)
    yield Trace('Grid Routing Distances', topic, 'row:signed column:signed',
                'A switch fabric has a controller at grid coordinates (0, 0). Each event describes one destination by signed row and column. A hop moves one unit horizontally or vertically along an unrestricted grid. Record the minimum number of hops from the controller to each destination.',
                'Horizontal and vertical displacement must both be covered.',
                nearest_grid, '', """
                samples.push_back(std::abs(row[i]) + std::abs(column[i]));""")
    yield Trace('Register Bit Flips', topic, 'word:counter',
                'An unsigned 16-bit register starts at zero. Each event overwrites it with word[i]. Record the number of bit positions that changed from the previous register value.',
                'XOR marks exactly the bit positions that differ. Count those set bits.',
                sequence_diffs, 'long long previous = 0;', """
                long long changed = word[i] ^ previous;
                int flips = 0;
                while (changed > 0) {
                    changed &= changed - 1;
                    ++flips;
                }
                samples.push_back(flips);
                previous = word[i];""")


DOMAINS = {
    'amount': '0 to 1,000,000',
    'positive': '1 to 1,000,000',
    'time': '0 to 1,000,000,000 in nondecreasing order',
    'signed': '−1,000,000 to 1,000,000',
    'drift': '−100 to 100',
    'status': '−1,000,000 to 1,000,000',
    'counter': '0 to 65,535',
    'address': '0 to 1,000,000,000',
    'flag': 'either 0 or 1',
    'id': '1 to 1,000,000',
    'align': 'powers of two from 1 to 64 inclusive',
}

PARAMETERS = {
    'width': '1 ≤ width ≤ n.',
    'groups': '1 ≤ groups ≤ n.',
    'budget': '0 ≤ budget ≤ 10¹⁵.',
    'target': '1 ≤ target ≤ 10¹⁵.',
    'tolerance': '0 ≤ tolerance ≤ 10¹⁵.',
}

CPP_HEADERS = {
    'algorithm': ('std::min', 'std::max', 'std::sort', 'std::find', 'std::lower_bound'),
    'cstdlib': ('std::abs',),
    'deque': ('std::deque',),
    'functional': ('std::greater',),
    'iterator': ('std::prev',),
    'map': ('std::map',),
    'numeric': ('std::accumulate',),
    'queue': ('std::priority_queue',),
    'set': ('std::set', 'std::multiset'),
    'utility': ('std::pair',),
    'vector': ('std::vector',),
}


def observations(domain, index, size, rng, column):
    """Exercise singletons, duplicates, exact boundaries, gaps and large inputs."""
    boundary = {
        'amount': [0, 1, 31, 63, 64, 32, 47, 48, 49],
        'positive': [1, 8, 16, 32, 64, 1, 4096, 32, 3],
        'time': [0, 1, 1, 2, 5, 8, 8, 10, 11],
        'signed': [3, 4, -3, -4, 8, 0, 1, 1, -1],
        'drift': [1, -1, 3, -1, 1, -3, -1, -1, 1],
        'status': [1, 2, 0, 1, -1, -1, -2, 3, 0],
        'counter': [65534, 65535, 0, 0, 1, 3, 7, 0, 65535],
        'address': [0, 4095, 4096, 8191, 8192, 4095, 0, 32768, 1],
        'flag': [1, 1, 0, 0, 0, 1, 0, 1, 0],
        'id': [1, 3, 3, 5, 2, 4, 5, 1, 6],
        'align': [1, 4, 16, 32, 64, 2, 2, 8, 64],
    }
    if index == 1:
        return [int(domain in ('positive', 'align', 'id'))]
    if index == 2:
        return [1] * size
    if index == 3:
        values = boundary[domain][:]
        if column and domain != 'time':
            values.reverse()
        return values
    if index == 7:
        large = {
            'amount': 1000000, 'positive': 1000000, 'signed': 1000000,
            'status': 1000000, 'drift': 100, 'time': 1000000000, 'id': 1000000,
            'counter': 65535, 'address': 1000000000, 'flag': 1, 'align': 64,
        }[domain]
        return [large]
    if index == 8:
        if domain == 'time':
            return [0, 0, 2, 2, 4, 4, 4, 1000000000]
        if domain in ('signed', 'drift', 'status'):
            top = 100 if domain == 'drift' else 1000000
            return [top, top, top, -top, top, -top, -top, -top]
        if domain == 'flag':
            return [0] * size
        if domain == 'id':
            return [1, 2, 5, 4, 3, 2, 1000000, 1]
        if domain == 'align':
            return [64, 32, 8, 16, 64, 8, 1, 2]
        top = {'counter': 65535, 'address': 1000000000}.get(domain, 1000000)
        return [top, 1, top, 2, 2, top, 3, 2] if column else [1, 1, top, top, top, top, 1, 1]
    if domain == 'time':
        return list(accumulate(rng.choices([0, 0, 1, 2, 3, 10, 20], k=size)))
    if domain == 'flag':
        return rng.choices([0, 1], k=size)
    if domain == 'status':
        return rng.choices([0, 1, 1, 2, 3, -1, -2, -3], k=size)
    if domain == 'address':
        return [rng.randrange(6) * 4096 + rng.choice([0, 1, 10, 4094, 4095]) for _ in range(size)]
    if domain == 'align':
        return [1 << rng.randrange(7) for _ in range(size)]
    if domain == 'id':
        return [rng.randint(1, rng.choice([3, 6, 9])) for _ in range(size)]
    if domain in ('signed', 'drift'):
        return rng.choices([-8, -4, -1, 0, 1, 2, 3, 5, 13], k=size)
    if domain == 'counter':
        return rng.choices([0, 1, 3, 4, 31, 255, 1024, 65535], k=size)
    return [rng.randint(int(domain == 'positive'), 12 if index in (0, 4, 10) else 110)
            for _ in range(size)]


def query_args(parameter, samples, index):
    n = len(samples)
    if not parameter:
        return []
    if parameter in ('width', 'groups'):
        if index in (2, 10):
            return [n]
        if index == 8:
            return [1]
        if index == 11:
            return [n - 1]
        return [max(1, n // 2)]
    if parameter == 'tolerance':
        if index in (2, 5, 8):
            return [0]
        return [(max(samples) - min(samples)) // 3]
    threshold = sum(samples[1:1 + max(1, n // 3)])
    if index in (1, 4, 8):
        threshold = 0
    if index in (6, 7):
        threshold = sum(samples) + 1
    if index == 5:
        threshold = max(samples)
    if parameter == 'target' and index in (0, 5, 9, 11):
        threshold = sum(samples) * 3 // 4
    return [max(1, threshold) if parameter == 'target' else threshold]


# Short diagnostic sequences for boundary effects that randomly drawn values
# rarely exercise, including multiple decoder boundaries in a single request.
SPECIAL_INPUTS = {
    'First Unique IDs': {
        0: [[1, 2, 3, 1, 2, 3]],
        9: [[1, 2, 5, 6, 4, 3, 1, 2, 5, 6, 4, 3]],
    },
    'Page Footprints': {
        0: [[0, 1, 4095, 4096, 8191, 8192], [4096, 4096, 4098, 8192, 16384, 1]],
        9: [[1, 1, 0, 0, 10, 20, 100, 110, 4095, 1, 0, 1],
            [1, 4096, 12288, 16384, 20480, 1, 1024, 4096, 2, 1, 4096, 8192]],
    },
    'Missing Sequence Counts': {
        0: [[1, 4, 2, 7, 3, 6]],
        9: [[1, 3, 2, 5, 4, 7, 6, 8, 9, 10, 14, 11]],
    },
    'Pipeline Bubble Counts': {
        0: [[0, 4, 5, 17, 30, 41], [2, 7, 1, 5, 8, 12]],
        9: [[0, 6, 8, 10, 10, 35, 36, 42, 50, 53, 63, 63],
            [3, 2, 5, 9, 1, 2, 2, 1, 1, 1, 4, 1]],
    },
    'Dominance Spans': {
        0: [[5, 4, 3, 2, 6, 1]],
        9: [[10, 8, 6, 4, 1, 2, 2, 6, 8, 1, 1, 5]],
    },
    'Hash Chain Lengths': {
        0: [[1, 9, 2, 17, 3, 0]],
        9: [[0, 8, 16, 3, 7, 15, 1, 9, 2, 10, 3, 4]],
    },
    'Circuit Breaker Rejections': {
        0: [[1, 1, 1, 1, 1, 0], [12, 6, 4, 8, 2, 1]],
        9: [[1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 1, 1], [3, 1, 5, 6, 2, 3, 7, 4, 1, 2, 4, 8]],
    },
    'Keyed Lock Waits': {
        0: [[2, 2, 2, 1, 1, 2], [7, 2, 4, 1, 5, 1]],
    },
    'Retry Backoff': {
        0: [[0, 0, 0, 1, 0, 0]],
    },
}


def examples(trace, query, seed):
    rng = random.Random(seed)
    inputs = [field.split(':')[1] for field in trace.inputs.split()]
    fixtures = []
    for index, size in enumerate([6, 1, 4, 9, 5, 8, 3, 1, 8, 12, 7, 13]):
        columns = SPECIAL_INPUTS.get(trace.name, {}).get(index)
        if columns is None:
            columns = [observations(domain, index, size, rng, i) for i, domain in enumerate(inputs)]
        samples = list(trace.oracle(*columns))
        assert len(samples) == size and min(samples) >= 0
        args = query_args(query.parameter, samples, index)
        expected = query.oracle(samples, *args)
        fixtures.append({
            'input': json.dumps(columns + args)[1:-1],
            'expected': str(expected),
        })
        if index == 0:
            first_trace = samples
    return fixtures, first_trace


def source_code(trace, query, name, columns):
    inputs = [f'const std::vector<long long>& {field}' for field, _ in columns]
    if query.parameter:
        kind = 'int' if query.parameter in ('width', 'groups') else 'long long'
        inputs.append(f'{kind} {query.parameter}')
    args = ',\n    '.join(inputs)
    signature = f'long long {name}(\n    {args})'
    body = [
        f'const int n = static_cast<int>({columns[0][0]}.size());',
        'std::vector<long long> samples;',
        'samples.reserve(n);',
    ]
    if trace.initialize:
        body.append(dedent(trace.initialize).strip())
    body.extend([
        'for (int i = 0; i < n; ++i) {',
        indent(dedent(trace.update).strip(), '    '),
        '}',
        '',
        dedent(query.code).strip(),
    ])
    code = indent('\n'.join(body), '    ')
    headers = [f'#include <{header}>' for header, methods in CPP_HEADERS.items()
               if any(method in code for method in methods)]
    declaration = '\n'.join(headers) + '\n\n' + signature + ' {\n'
    starter = declaration + '    // TODO: Reconstruct the samples and compute the requested result.\n    return 0;\n}'
    reference = declaration + code + '\n}'
    return starter, reference


def make_problem(position, trace, query):
    title = query.name + ' ' + trace.name
    words = re.findall('[a-z0-9]+', title.lower())
    slug = 'systems-' + '-'.join(words)
    name = 'systems' + ''.join(word.capitalize() for word in words)
    columns = [field.split(':') for field in trace.inputs.split()]
    starter, reference = source_code(trace, query, name, columns)
    fixtures, first_trace = examples(trace, query, position)
    constraints = ['The input vectors have equal length n with 1 ≤ n ≤ 10,000.'
                   if len(columns) > 1 else 'The input vector has length n with 1 ≤ n ≤ 10,000.']
    for field, domain in columns:
        constraints.append(f'Values in {field} are {DOMAINS[domain]}.')
    if query.parameter:
        constraints.append(PARAMETERS[query.parameter])
    constraints.append('Use 64-bit arithmetic for measurements and totals. Aim for subquadratic time.')
    problem = {
        'position': position,
        'slug': slug,
        'title': title,
        'summary': f'{trace.name}. {query.task}',
        'topic': trace.topic,
        'difficulty': ('Easy', 'Medium', 'Hard')[min(2, trace.level + query.level)],
        'description': [trace.rule, query.task],
        'constraints': constraints,
        'hint': f'{trace.hint} {query.hint}',
        'starter': starter,
        'reference': reference,
        'explanation': (f'{trace.hint} The first example produces the sample sequence {first_trace}. '
                        f'{query.explanation} For the example, the result is {fixtures[0]["expected"]}.'),
        'functionName': name,
        'cases': fixtures[:7],
    }
    private = {'functionName': name, 'cases': fixtures[7:]}
    return problem, private


def problems():
    traces = [*risk(), *performance(), *communications(), *concurrency(), *data_structures(),
              *reliability(), *algorithms()]
    position = 365
    # Interleave models across each pass so adjacent exercises cover different systems.
    for group, options in enumerate(queries()):
        for index, trace in enumerate(traces):
            query = options[(index * (1 + group % 4) + group) % len(options)]
            # Duplicate counts are monotone, so alternating moves are trivial.
            if trace.name == 'Duplicate Backlogs' and group == 1:
                query = options[0]
            yield make_problem(position, trace, query)
            position += 1
