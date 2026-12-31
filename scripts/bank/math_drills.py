"""Build the numerical reasoning strand. Every calculation uses exact arithmetic."""

from fractions import Fraction as F
from itertools import islice
from math import comb, factorial, gcd, lcm, perm
from statistics import median


def question(code, title, topic, difficulty, unit, prompt, hint, steps, result):
    value = F(result)
    if value.denominator == 1:
        display = str(value)
        answer = int(value)
    elif 10000 % value.denominator == 0:
        display = str(float(value))
        answer = float(value)
    else:
        display = str(value)
        answer = float(value)
        prompt += ' Give an exact fraction.'
    if unit == '%':
        display += '%'
    public = dict(title=title, topic=topic, difficulty=difficulty, unit=unit,
                  question=prompt, hint=hint, explanation=f'{steps} This gives {display}.')
    return code, public, answer


def dice(i):
    n = [4, 6, 8, 10, 12, 14, 16, 20][i]
    lower = 2 + i
    upper = n - 1
    setup = f'Roll two independent fair dice numbered 1 to {n}. '
    total = n * n

    yield question('dice-maximum', f'Both rolls below {upper} on {n}-sided dice',
                   'Probability', 'Easy', 'probability',
                   setup + f'What is the probability that the maximum roll is strictly below {upper}?',
                   f'Each die must be in the lowest {upper - 1} faces.',
                   f'There are {upper - 1} eligible values for each roll. Divide ({upper - 1})² by {total}.',
                   F((upper - 1) ** 2, total))

    gap = lower - 1
    yield question('dice-gap', f'A gap of {gap} on {n}-sided dice',
                   'Probability', 'Medium', 'probability',
                   setup + f'How likely is it that the absolute difference of the two values equals {gap}?',
                   'Choose the smaller value and decide which die shows it.',
                   f'The smaller face ranges from 1 through {n - gap}. There are two orders, so divide {2 * (n - gap)} by {total}.',
                   F(2 * (n - gap), total))

    target = n + lower
    yield question('dice-sum-tail', f'Sum of at least {target} on two dice',
                   'Probability', 'Medium', 'probability',
                   setup + f'What is the probability of a total of at least {target}?',
                   f'Count the pairs for each sum from {target} through {2*n}.',
                   f'The counts descend from {2*n - target + 1} to 1. Their sum is {comb(2*n-target+2, 2)}. Divide by {total}.',
                   F(comb(2*n-target+2, 2), total))

    yield question('dice-conditional', f'Doubles given a maximum of {upper}',
                   'Probability', 'Medium', 'probability',
                   setup + f'The larger result, counting a tie as the maximum, is {upper}. What is the chance the two rolls match?',
                   f'Count all ordered pairs whose maximum is exactly {upper}.',
                   f'There are {upper}² − {upper - 1}² = {2 * upper - 1} possible pairs, and only ({upper}, {upper}) is a double.',
                   F(1, 2 * upper - 1))

    yield question('dice-order', f'Strictly increasing rolls with {n} faces',
                   'Combinatorics', 'Medium', 'probability',
                   f'Roll a fair {n}-sided die three times independently. What is the probability the three values are strictly increasing in order of appearance?',
                   'Each set of three distinct faces produces one increasing sequence.',
                   f'Choose three of {n} faces in {comb(n, 3)} ways. Only the sorted order works, out of {n**3} possible triples.',
                   F(comb(n, 3), n**3))

    yield question('dice-minimum', f'Expected lower roll with {n} faces',
                   'Expected value', 'Hard', 'points',
                   setup + 'Your score is the smaller face, with a tie paying the common value. Find your expected score.',
                   f'Sum the probabilities that the smaller face reaches each level from 1 to {n}.',
                   f'At level k, both dice must show at least k. The expectation is the sum of squares from 1 through {n}, divided by {total}. The numerator is {n*(n+1)*(2*n+1)//6}.',
                   F((n+1)*(2*n+1), 6*n))

    yield question('dice-single-redraw', f'One reroll of a {n}-sided die',
                   'Betting games', 'Medium', 'points',
                   f'A fair die has faces 1 through {n}. After one roll you may keep it or replace it with an independent roll that you must keep. What is the expected final score under optimal play?',
                   'Compare each face to the unconditional mean of a new roll.',
                   f'Reroll 1 through {n//2}, for a conditional mean of {(n+1)/2}. Keep the upper half, which sums to {sum(range(n//2+1, n+1))}. Average these contributions over {n} initial faces.',
                   F(n+1, 4) + F(sum(range(n//2+1, n+1)), n))


def draws(i):
    red = i + 4
    blue = [6, 4, 8, 5, 7, 11, 6, 9][i]
    n = red + blue
    k = 3 + i % 3
    label = f'{red} red, {blue} blue'
    setup = f'A bag holds {red} red and {blue} blue chips. Draw uniformly without replacement. '
    total = comb(n, k)
    yield question('chip-exact', f'Two reds among {k} draws from {n}',
                   'Probability', 'Medium', 'probability',
                   setup + f'What is the probability exactly two of the first {k} chips are red?',
                   f'Choose two reds and {k-2} blues, with no ordering requirement.',
                   f'The number of favorable samples is C({red},2) × C({blue},{k-2}) = {comb(red,2)*comb(blue,k-2)}. Divide by C({n},{k}) = {total}.',
                   F(comb(red, 2) * comb(blue, k-2), total))

    yield question('chip-majority', f'Red majority with {label}',
                   'Probability', 'Medium', 'probability',
                   setup + f'What is the chance of a strict red majority in a sample of {k}?',
                   f'Start the count at {k//2+1} red chips.',
                   f'For j from {k//2+1} through {k}, add C({red},j) × C({blue},{k} − j). Divide by the {total} equally likely samples.',
                   F(sum(comb(red,j)*comb(blue,k-j) for j in range(k//2+1,k+1)), total))

    yield question('chip-change', f'Color changes with {label}',
                   'Expected value', 'Hard', 'changes',
                   setup + 'Line up all the chips in draw order. What is the expected number of adjacent pairs with different colors?',
                   f'Use an indicator for each of the {n-1} adjacent pairs. They can be dependent.',
                   f'Any pair differs with probability 2 × {red} × {blue} / ({n} × {n-1}). Multiply by {n-1} to sum the expectations.',
                   F(2*red*blue, n))

    yield question('chip-first', f'Waiting for red with {label}',
                   'Expected value', 'Medium', 'draws',
                   setup + 'What is the expected number of draws up to and including the first red chip?',
                   'Use the gaps between the red chips, including both outer gaps.',
                   f'By symmetry each of {red+1} gaps has {blue}/{red+1} blue chips on average. Add one draw for the first red.',
                   F(n+1, red+1))

    yield question('chip-posterior', f'One red confirmed among {label}',
                   'Probability', 'Medium', 'probability',
                   setup + 'You learn that at least one of the first two chips is red. What is the conditional probability that both are red?',
                   'The condition rules out pairs of two blues.',
                   f'Count {comb(red,2)} red pairs. The admissible sample count is C({n},2) − C({blue},2) = {comb(n,2)-comb(blue,2)}.',
                   F(comb(red, 2), comb(n,2) - comb(blue, 2)))

    yield question('chip-third', f'Third red at draw {k+2} with {label}',
                   'Probability', 'Hard', 'probability',
                   setup + f'What is the probability the third red appears on draw {k+2}?',
                   f'The first {k+1} draws must contain two reds and draw {k+2} must be red.',
                   f'Choose red positions in the full sequence. Pick two among the first {k+1}, fix the next one, then choose {red-3} positions among {n-k-2} left. Divide by C({n},{red}).',
                   F(comb(k+1,2) * comb(n-k-2,red-3), comb(n,red)))

    yield question('chip-dispersion', f'Red count variance with {label}',
                   'Statistics', 'Hard', 'chips²',
                   setup + f'Find the variance of the number of red chips in {k} draws.',
                   'Apply the finite population correction to the independent-draw variance.',
                   f'The success fraction is {red}/{n}. The variance is {k} × ({red}/{n}) × ({blue}/{n}) × ({n-k}/{n-1}).',
                   F(k*red*blue*(n-k), n*n*(n-1)))


def coins(i):
    n = 5 + i
    k = 2 + i // 2
    trials = f'Flip a fair coin {n} times independently. '
    outcomes = 2**n
    yield question('coin-count', f'Exactly {k} heads in {n} flips',
                   'Probability', 'Easy', 'probability',
                   trials + f'What is the probability of exactly {k} heads?',
                   'Choose the locations of the heads.',
                   f'There are C({n},{k}) = {comb(n,k)} choices out of {outcomes} equally likely strings.',
                   F(comb(n,k), outcomes))

    yield question('coin-head-gap', f'Separated heads across {n} flips',
                   'Combinatorics', 'Medium', 'ways',
                   trials + f'How many sequences have exactly {k} heads, with no adjacent heads?',
                   'Place the tails first. Every gap can hold at most one head.',
                   f'The {n-k} tails define {n-k+1} gaps including the ends. Choose {k} of those gaps, giving C({n-k+1},{k}).',
                   comb(n-k+1,k))

    yield question('coin-isolated', f'Isolated interior heads in {n} flips',
                   'Expected value', 'Medium', 'heads',
                   trials + 'Count heads with a tail immediately before and after them. What is the expected count?',
                   'Each interior position is the center of a three-flip window.',
                   f'Each of {n-2} windows equals THT with probability 1/8. Linearity of expectation gives {n-2}/8.',
                   F(n-2,8))

    yield question('coin-no-pair', f'Avoid consecutive tails for {n} flips',
                   'Probability', 'Hard', 'probability',
                   trials + 'What is the probability that consecutive tails never occur?',
                   'A legal string ends in H or, for length at least two, in HT.',
                   f'The counts begin at 1 for length zero and 2 for length one. Each new count is the sum of the previous two. After {n} flips divide the count by {outcomes}.',
                   F(sum(comb(n-j+1,j) for j in range(n//2+1)), outcomes))

    yield question('coin-run', f'First streak of {k+1} heads after {n} calibration tosses',
                   'Stochastic processes', 'Hard', 'flips',
                   f'You have already observed {n} independent fair coin flips ending in exactly {k-1} consecutive heads. How many additional flips do you expect to need to first reach {k+1} consecutive heads from this point?',
                   'After tails, the current streak resets to zero. Each new high in streak length needs twice the expected effort of the previous one.',
                   f'Let D(j) be the expected time to go from j consecutive heads to j+1. Conditioning on the next toss gives D(0) = 2 and D(j) = 2D(j−1). Add 2^{k} and 2^{k+1} for the two remaining stages.',
                   2**k + 2**(k+1))

    p = F(i+1,10)
    yield question('coin-parity', f'Odd heads at a {10*(i+1)}% head rate',
                   'Probability', 'Hard', 'probability',
                   f'A coin lands heads independently with probability {10*(i+1)}% on each of {n} flips. What is the probability of an odd number of heads?',
                   'Subtract the odd terms from the even terms using a binomial expansion.',
                   f'With p = {p}, even probability minus odd probability is (1 − 2p)^{n}. The two probabilities sum to one. Thus the odd part is (1 − (1 − 2p)^{n})/2.',
                   (1 - (1-2*p)**n)/2)

    yield question('coin-walk', f'Walk above zero after {n} steps',
                   'Probability', 'Medium', 'probability',
                   trials + f'Start at zero and move up by 2 for heads and down by 1 for tails. What is the probability of finishing strictly above zero?',
                   f'If there are j heads, the final position equals 3j − {n}.',
                   f'Sum C({n},j) for j from {n//3+1} to {n} and divide by {outcomes}.',
                   F(sum(comb(n,j) for j in range(n//3+1,n+1)), outcomes))

    yield question('coin-run-count', f'Exactly {k} runs in {n} flips',
                   'Combinatorics', 'Medium', 'sequences',
                   trials + f'A run is a maximal block of identical outcomes. How many sequences contain exactly {k} runs?',
                   'Choose the first outcome, then choose where a change occurs.',
                   f'Pick {k-1} of the {n-1} internal gaps for a change. The first outcome has two choices. The total is 2 × C({n-1},{k-1}).',
                   2*comb(n-1,k-1))


def queues(i):
    n = i + 5
    k = 2 + i // 3
    setup = f'{n} distinct orders, including A and B, are queued in a uniformly random order. '
    yield question('queue-between', f'Orders between A and B in a queue of {n}',
                   'Expected value', 'Medium', 'orders',
                   setup + 'What is the expected number of orders strictly between A and B?',
                   'For a third order, which of the three is in the middle?',
                   f'Each of the {n-2} other orders has probability 1/3 of being the middle one among itself, A and B. Add the expectations.',
                   F(n-2,3))

    yield question('queue-block', f'Keep {k} priority orders together among {n}',
                   'Combinatorics', 'Medium', 'ways',
                   setup + f'A designated group of {k} orders must appear consecutively in any internal order. How many arrangements qualify?',
                   'Count the group as a single object, then arrange its members.',
                   f'The group plus all remaining orders give {n-k+1} objects. Multiply {n-k+1}! by {k}! for the internal order.',
                   factorial(n-k+1)*factorial(k))

    yield question('queue-endpoints', f'Keep two clients apart across {n} positions',
                   'Combinatorics', 'Medium', 'probability',
                   setup + f'What is the probability that at least {k} orders are strictly between A and B?',
                   'Pick an unordered pair of positions. Count valid choices for the second position given the first.',
                   f'The allowed counts for the later position decrease from {n-k-1} to 1. Divide C({n-k},2) by C({n},2).',
                   F(comb(n-k,2),comb(n,2)))

    yield question('queue-records', f'New price highs in a queue of {n}',
                   'Expected value', 'Medium', 'records',
                   setup + 'All prices are distinct. A record is an order priced above every earlier one, including the first order by convention. What is the expected number of records?',
                   'Consider the rank of the most recent item in each prefix.',
                   f'At position j, each of j orders is equally likely to be highest. Sum 1/j for j from 1 to {n}.',
                   sum(F(1,j) for j in range(1,n+1)))

    yield question('queue-inversions', f'Sequence inversions among {n} arrivals',
                   'Expected value', 'Easy', 'pairs',
                   setup + 'Their original timestamps are distinct. What is the expected number of pairs that appear in reverse timestamp order?',
                   'Each pair has an equal chance to appear in either order.',
                   f'Of C({n},2) = {comb(n,2)} possible pairs, each contributes 1/2 in expectation.',
                   F(comb(n,2),2))

    yield question('queue-fixed', f'Exactly {k} orders keep their places among {n}',
                   'Combinatorics', 'Hard', 'ways',
                   setup + f'There is a fixed initial ordering. How many permutations keep exactly {k} orders at their initial positions?',
                   f'Choose the {k} fixed positions, then derange everything else.',
                   f'For m = {n-k}, inclusion-exclusion counts derangements as the alternating sum of m!/j! for j from 0 to m. Multiply by C({n},{k}).',
                   comb(n,k) * sum((-1)**j * (factorial(n-k)//factorial(j)) for j in range(n-k+1)))

    yield question('queue-cycles', f'Circular schedule for {n} distinct feeds',
                   'Combinatorics', 'Medium', 'ways',
                   f'Arrange {n} distinct feeds in a cycle. Rotations count as identical and reversing direction counts as different. Two designated feeds must never be neighbors. How many cycles qualify?',
                   'Fix one designated feed, then exclude both of its neighbors for the other.',
                   f'The second designated feed has {n-3} allowed slots after fixing the first. Arrange all others in {n-2}! ways.',
                   (n-3)*factorial(n-2))

    yield question('queue-first', f'First priority fill among {n} queued orders',
                   'Probability', 'Medium', 'probability',
                   setup + f'Exactly {k} orders are priority orders. What is the chance that the first priority order is in position 3?',
                   'The first two must be ordinary and the third must be priority.',
                   f'The product is ({n-k}/{n}) × ({n-k-1}/{n-1}) × ({k}/{n-2}).',
                   F((n-k)*(n-k-1)*k,n*(n-1)*(n-2)))


def allocations(i):
    units = 10 + i
    venues = 3 + (i % 4)
    setup = f'Allocate {units} identical lots to {venues} distinct venues. '
    yield question('alloc-any', f'Distribute {units} lots with empty venues allowed',
                   'Combinatorics', 'Easy', 'ways',
                   setup + 'Venues may receive zero lots. How many allocations are possible?',
                   'Use separators between the venues.',
                   f'Place {venues-1} separators among {units+venues-1} positions. The count is C({units+venues-1},{venues-1}).',
                   comb(units+venues-1,venues-1))

    yield question('alloc-positive', f'Cover all venues with {units} lots',
                   'Combinatorics', 'Easy', 'ways',
                   setup + 'Each venue must receive at least one. How many allocations are possible?',
                   'Reserve one per venue before counting.',
                   f'After reserving {venues} lots, split {units-venues} lots freely. The count is C({units-1},{venues-1}).',
                   comb(units-1, venues-1))

    cap = units//2
    yield question('alloc-cap', f'Cap any one venue at half of {units} lots',
                   'Combinatorics', 'Hard', 'ways',
                   setup + f'No venue may receive more than {cap} lots. Empty venues are allowed. How many allocations qualify?',
                   'At most one venue can breach this cap. Subtract those cases.',
                   f'Start with C({units+venues-1},{venues-1}). For each of {venues} possible offending venues, reserve {cap+1} lots there and subtract C({units-cap+venues-2},{venues-1}).',
                   comb(units+venues-1, venues-1) - venues * comb(units-cap+venues-2,venues-1))

    yield question('alloc-two', f'Exactly two active venues for {units} lots',
                   'Combinatorics', 'Easy', 'ways',
                   setup + 'Exactly two venues must receive a positive amount. How many allocations are there?',
                   'Choose the venue pair first, then choose an interior split point.',
                   f'Each of the {comb(venues,2)} venue pairs allows {units-1} positive splits.',
                   comb(venues, 2)*(units-1))

    yield question('alloc-distinct', f'Randomly route {units} labeled tickets',
                   'Expected value', 'Medium', 'venues',
                   f'Each of {units} orders independently selects one of {venues} venues uniformly. How many venues are expected to receive at least one order?',
                   'Compute the chance that a given venue receives nothing.',
                   f'Any venue is empty with probability ({venues-1}/{venues})^{units}. Multiply one minus that probability by {venues}.',
                   venues * (1 - F(venues-1,venues)**units))

    yield question('alloc-pairs', f'Route collisions across {units} orders',
                   'Expected value', 'Easy', 'pairs',
                   f'Each of {units} orders independently selects one of {venues} venues uniformly. What is the expected number of unordered pairs routed to the same venue?',
                   'For each pair, condition on where the first order goes.',
                   f'Any pair collides with probability 1/{venues}. There are C({units},2) possible pairs.',
                   F(comb(units,2), venues))

    yield question('alloc-once', f'One isolated order among {units} tickets',
                   'Probability', 'Medium', 'probability',
                   f'Route {units} orders independently and uniformly to {venues} venues. What is the probability a particular venue receives exactly one order?',
                   'Choose which order lands there, then exclude the venue for every other order.',
                   f'There are {units} choices for the single hit. Its probability is 1/{venues} and each of the other {units-1} orders misses with probability {venues-1}/{venues}.',
                   F(units*(venues-1)**(units-1),venues**units))

    yield question('alloc-cover', f'Use all {venues} routes for {units} distinct tickets',
                   'Combinatorics', 'Hard', 'ways',
                   f'Assign {units} distinct tickets to {venues} distinct venues. Every venue must receive at least one. How many assignments work?',
                   'Apply inclusion-exclusion to the events that particular venues are unused.',
                   f'For j excluded venues, there are C({venues},j) ways to exclude them and ({venues} − j)^{units} assignments. Sum the terms for j = 0 to {venues} with signs starting positive and alternating.',
                   sum((-1)**j * comb(venues,j)*(venues-j)**units for j in range(venues+1)))


def signals(i):
    names = ['stale quote', 'crossed market', 'size mismatch', 'price jump', 'late update',
             'duplicate trade', 'stale order', 'route failure']
    event = names[i]
    base = [2, 5, 10, 15, 20, 25, 30, 40][i]
    hit = 75 + (i*7) % 24
    false = 3 + i
    pos = base*hit
    neg = (100-base)*false
    sample = (f'A {event} occurs on {base}% of snapshots. A detector alerts on {hit}% of affected '
              f'snapshots and {false}% of unaffected ones. ')

    yield question('signal-alert', f'Alert frequency for a {event}',
                   'Probability', 'Easy', '%',
                   sample + 'What percentage of snapshots produce an alert?',
                   'Add the true-positive and false-positive frequencies.',
                   f'Out of 10,000 snapshots, expect {pos} alerts with the event and {neg} without it. Divide the total by 100 to convert to a percentage.',
                   F(pos+neg,100))

    yield question('signal-positive', f'Trusting a {event} alert',
                   'Probability', 'Medium', 'probability',
                   sample + 'Given an alert, what is the probability the event actually occurred?',
                   'Restrict the denominator to all alerts.',
                   f'Out of 10,000 snapshots, expect {pos} true positives among {pos+neg} total alerts. Divide those two counts.',
                   F(pos,pos+neg))

    misses = base*(100-hit)
    yield question('signal-negative', f'Hidden risk after a clean {event} check',
                   'Probability', 'Medium', 'probability',
                   sample + 'Given no alert, what is the probability the event occurred?',
                   'Find the number of misses and the number of snapshots without alerts in a sample of 10,000.',
                   f'The expected counts are {misses} misses and {10000-pos-neg} snapshots with no alert. Divide the former by the latter.',
                   F(misses,10000-pos-neg))

    yield question('signal-paired', f'Two detectors flag a {event}',
                   'Probability', 'Hard', 'probability',
                   sample + 'A second identical detector runs independently of the first conditional on the true state. Both alert. What is the probability the event occurred?',
                   'Square the conditional likelihoods before applying Bayes’ rule.',
                   f'True events receive weight {base} × {hit}² and non-events receive weight {100-base} × {false}². Divide the first weight by the sum.',
                   F(base*hit**2,base*hit**2+(100-base)*false**2))

    yield question('signal-conflict', f'Detectors disagree about a {event}',
                   'Probability', 'Hard', 'probability',
                   sample + 'Another identical detector runs independently of the first conditional on the true state. Exactly one alerts. What is the chance the event occurred?',
                   'There are two ways to disagree under each possible state.',
                   f'Cancel the common factor of two. The event weight is {base} × {hit} × {100-hit} and the other weight is {100-base} × {false} × {100-false}. Normalize the first weight.',
                   F(pos*(100-hit),pos*(100-hit)+neg*(100-false)))

    cost = 4 + i
    yield question('signal-cost', f'Loss budget for a {event} detector',
                   'Expected value', 'Medium', '$',
                   sample + f'A miss costs ${cost} and a false alert costs $1. Correct classifications cost nothing. Find the expected total cost on 10,000 snapshots.',
                   'Calculate the expected cost of each type of mistake separately.',
                   f'Expect {misses} misses at ${cost} each plus {neg} false positives at $1 each. Add the two costs.',
                   misses*cost + neg)

    yield question('signal-inverse', f'Infer the hidden {event} rate',
                   'Statistics', 'Medium', '%',
                   f'A detector alerts on {hit}% of snapshots with a {event} and {false}% of all other snapshots. Its overall alert rate is {(pos+neg)/100}%. What percentage of snapshots have the event?',
                   'Treat the overall alert rate as a weighted average of the two conditional rates.',
                   f'For prevalence p as a fraction, solve {false} + ({hit} − {false})p = {(pos+neg)/100}. Multiply p by 100.',
                   base)


def regimes(i):
    up = 10 + 5*i
    down = [30, 20, 50, 15, 40, 25, 10, 35][i]
    setup = (f'A two-state Markov model updates once per minute. Calm switches to busy with probability {up}% '
             f'and busy switches to calm with probability {down}% each minute. ')
    p = F(up,100)
    q = F(down,100)

    yield question('busy-equilibrium', f'Long-run activity at a {up}% entry rate',
                   'Stochastic processes', 'Medium', 'probability',
                   setup + 'What is the stationary probability of a busy minute?',
                   'At equilibrium, the flow into the busy state equals the flow out.',
                   f'With busy probability b, solve (1 − b) × {up} = b × {down}. Thus b = {up}/{up+down}.',
                   p/(p+q))

    yield question('busy-first', f'Wait for activity with {up}% entry',
                   'Stochastic processes', 'Easy', 'minutes',
                   setup + 'Starting calm now, how many minutes do you expect to wait until the first busy state?',
                   'The first switch time is geometric.',
                   f'Every calm minute provides another {up}% chance to switch, so the expected wait is 100/{up}.',
                   1/p)

    yield question('busy-two', f'Busy in two minutes with {up}% entry',
                   'Probability', 'Medium', '%',
                   setup + 'Starting calm, what percentage chance is there of being busy exactly two minutes from now?',
                   'Split according to the state after one minute.',
                   f'The two paths are calm then busy, and busy then busy. Their percentage weights sum to ({100-up} × {up} + {up} × {100-down}) / 100.',
                   100*((1-p)*p + p*(1-q)))

    yield question('busy-three', f'Calm in three steps at {down}% exit',
                   'Stochastic processes', 'Hard', 'probability',
                   setup + 'You start busy. Find the probability of being calm three minutes later.',
                   'Update the calm probability by conditioning on the previous state at every step.',
                   f'Start with c = 0. Apply c ← ({100-up}c + {down}(1 − c)) / 100 three times. The intermediate probabilities are {q} and {q*(2-p-q)}.',
                   q*(1+(1-p-q)+(1-p-q)**2))

    yield question('busy-switches', f'Stationary transitions with {down}% exit',
                   'Expected value', 'Hard', 'switches',
                   setup + 'Begin in the stationary distribution. What is the expected number of switches during the next 100 transitions?',
                   'Count both directions. Their stationary frequencies are equal.',
                   f'The stationary calm fraction is {down}/{up+down}. Multiply it by {up}/100 to get the per-step entry rate, then multiply by 2 × 100.',
                   200*p*q/(p+q))

    yield question('busy-repeat', f'First return to calm with {up}% entry',
                   'Stochastic processes', 'Medium', 'minutes',
                   setup + 'You are calm now. What is the expected number of minutes until the next calm observation? Staying calm on the first transition counts as a return.',
                   'Spend one step, then wait for an exit from busy only if the state changed.',
                   f'The initial step costs one minute. With probability {p} there is an extra geometric wait of 1/({q}) minutes.',
                   1+p/q)

    yield question('busy-persistence', f'Autocorrelation with {up}% entry and {down}% exit',
                   'Statistics', 'Hard', 'correlation',
                   setup + 'In stationarity let X be 1 when busy and 0 otherwise. What is the lag-one correlation of X?',
                   'The regression of the next indicator on the current one is affine, and both have equal variance.',
                   f'The conditional mean of the next X is {p} + (1 − {p} − {q})X. The coefficient equals the covariance divided by stationary variance.',
                   1-p-q)


def races(i):
    a = i + 2
    b = [7, 5, 2, 9, 4, 6, 11, 3][i]
    setup = (f'Buy and sell arrivals follow independent Poisson processes at {a} and {b} events per minute, respectively. ')
    rate = a + b
    k = 3 + i%3

    yield question('arrival-next', f'The next side at {rate} arrivals per minute, {a} buys',
                   'Stochastic processes', 'Easy', 'probability',
                   setup + 'What is the chance that the next arrival is a sell?',
                   'For independent exponential waiting times, each rate competes against the total.',
                   f'Divide the sell rate {b} by the aggregate rate {rate}.',
                   F(b,rate))

    yield question('arrival-first-time', f'Wait for any arrival at buy rate {a}',
                   'Expected value', 'Easy', 'seconds',
                   setup + 'How many seconds do you expect to wait until the next arrival of either kind?',
                   'Add the rates in minutes, then convert the reciprocal to seconds.',
                   f'The combined process has rate {rate} per minute, so the expected waiting time is 60/{rate} seconds.',
                   F(60,rate))

    yield question('arrival-before', f'Buys before the {k}th sell at rate {b}',
                   'Expected value', 'Medium', 'orders',
                   setup + f'What is the expected number of buys before sell number {k}?',
                   'First calculate the expected waiting time for the specified sell.',
                   f'The mean wait for {k} sells is {k}/{b} minutes. The independent buy flow contributes {a} events per minute in expectation.',
                   F(k*a,b))

    yield question('arrival-reverse', f'Both sides observed with buy rate {a}',
                   'Expected value', 'Hard', 'minutes',
                   setup + 'Start with an empty log. What is the expected time until the log contains at least one arrival from each side?',
                   'For any two values, the maximum plus the minimum equals the sum.',
                   f'Subtract the expected minimum wait 1/{rate} from the sum of the two expected waits 1/{a} + 1/{b}.',
                   F(1,a)+F(1,b)-F(1,rate))

    yield question('arrival-conditional', f'One buy among {k} arrivals at rate {a}',
                   'Probability', 'Medium', 'probability',
                   setup + f'Exactly {k} orders arrive in a minute. What is the conditional probability of exactly one buy?',
                   'Conditional on the total, the count of buys is binomial.',
                   f'Choose which of the {k} arrivals is a buy. Its probability is {a}/{rate} and the other {k-1} arrivals each have sell probability {b}/{rate}.',
                   F(k*a*b**(k-1),rate**k))

    yield question('arrival-first-buy', f'Queue imbalance at buy rate {a}',
                   'Statistics', 'Medium', 'orders²',
                   setup + f'What is the variance of the number of buys minus the number of sells over {k} minutes?',
                   'Each Poisson count has variance equal to its mean. The covariance is zero.',
                   f'Both variances enter with positive weight after squaring the coefficients. Sum {k} × {a} and {k} × {b}.',
                   k*rate)

    yield question('arrival-exact', f'Two consecutive sells before a buy at rate {a}',
                   'Probability', 'Medium', 'probability',
                   setup + 'What is the probability that two sells arrive before the first buy?',
                   'Examine the sides of the first two arrivals. Later arrivals have no bearing on success.',
                   f'Each event independently has sell probability {b}/{rate}. Both events must be sells, so square that probability.',
                   F(b,rate)**2)


def bankroll(i):
    initial = i+2
    limit = [7, 9, 10, 12, 13, 15, 17, 20][i]
    setup = (f'Your bankroll starts at ${initial}. Each independent fair toss adds $1 for heads or takes $1 for tails. '
             f'You stop at $0 or ${limit}. ')
    yield question('walk-ruin', f'Ruin starting with ${initial} at a ${limit} table',
                   'Betting games', 'Medium', 'probability',
                   setup + 'What is the probability of finishing at zero?',
                   'The expected final wealth equals initial wealth for this bounded fair walk.',
                   f'The upper boundary is reached with probability {initial}/{limit}. Take the complement.',
                   F(limit-initial, limit))

    yield question('walk-duration', f'Duration of a fair game from ${initial} to ${limit}',
                   'Betting games', 'Hard', 'tosses',
                   setup + 'Find the expected number of tosses before stopping.',
                   'If t(x) is the mean remaining duration, its second difference is −2 and both endpoint values are zero.',
                   f'The recurrence t(x) = 1 + (t(x−1) + t(x+1))/2 has solution x({limit} − x). Evaluate at x = {initial}.',
                   initial*(limit-initial))

    yield question('walk-ending-variance', f'Final bankroll dispersion at ${limit}',
                   'Statistics', 'Medium', '$²',
                   setup + 'What is the variance of the final bankroll?',
                   'The two possible terminal values are zero and the target. Determine their probabilities using the fair-game property.',
                   f'The chance of hitting the upper boundary is {initial}/{limit}. Thus the second moment is {initial} × {limit}. Subtract {initial}².',
                   initial*(limit-initial))

    intermediate = initial + 1 + i%2
    yield question('walk-visit', f'Expected revisits to ${intermediate} on the way to ${limit}',
                   'Stochastic processes', 'Hard', 'visits',
                   setup + f'What is the expected number of visits to bankroll ${intermediate}, counting the first visit if one occurs?',
                   'Find the probability of ever reaching that level, then the probability of absorption before a return after each visit.',
                   f'You reach the level with probability {initial}/{intermediate}. Once there, the chance of absorption before a return is (1/{intermediate} + 1/{limit-intermediate})/2 by conditioning on the first step. Divide the reach probability by this escape probability.',
                   F(2*initial*(limit-intermediate),limit))

    yield question('walk-biased', f'Biased walk to ${limit} from ${initial}',
                   'Betting games', 'Hard', 'probability',
                   f'Start at ${initial}. Independently each round you win $1 with probability 2/3 or lose $1 otherwise. Stop at $0 or ${limit}. What is the probability you hit the upper boundary first?',
                   'The hitting probability h(x) satisfies 3h(x) = 2h(x+1) + h(x−1). Try a constant plus a power of 1/2.',
                   f'The boundary conditions h(0) = 0 and h({limit}) = 1 give h(x) = (1 − 2^(−x))/(1 − 2^(−{limit})). Substitute x = {initial}.',
                   (1 - F(1, 2**initial))/(1 - F(1, 2**limit)))

    yield question('walk-even-odds', f'Fair odds on a successful climb from ${initial}',
                   'Betting games', 'Medium', '$',
                   setup + 'A separate side bet loses $1 if you go broke and earns a net profit of x dollars if you hit the target. Find x for a fair side bet.',
                   'The probability of a successful climb is the initial bankroll divided by the target.',
                   f'The two odds are {initial}/{limit} and {limit-initial}/{limit}. Setting net expectation to zero gives {initial}x = {limit-initial}.',
                   F(limit-initial,initial))


def wagers(i):
    prob = [55, 60, 65, 70, 75, 80, 85, 90][i]
    p = F(prob, 100)
    win = [2, 3, 4, 5, 3, 2, 5, 4][i]
    lose = 1 + i % 2
    edge = p * win - (1-p)*lose
    setup = f'An independent wager wins ${win} net with probability {prob}% and loses ${lose} otherwise. '

    yield question('wager-fee', f'Maximum fee on a {prob}% wager',
                   'Betting games', 'Easy', '$',
                   setup + 'Find the largest fixed fee per wager that leaves nonnegative expected profit.',
                   'The fee exactly consumes the edge at break-even.',
                   f'Multiply ${win} by {prob}% and subtract ${lose} times {100-prob}%.',
                   edge)

    yield question('wager-vol', f'Variance of a {prob}% wager',
                   'Statistics', 'Medium', '$²',
                   setup + 'What is the variance of the net outcome of one wager?',
                   'Express the outcome as a constant plus a scaled success indicator.',
                   f'The two outcomes differ by ${win+lose}. Multiply ({win+lose})² by {p} × {1-p}.',
                   (win+lose)**2*p*(1-p))

    yield question('wager-kelly', f'Kelly fraction at a {prob}% hit rate',
                   'Betting games', 'Hard', '%',
                   f'You can stake any fraction of wealth on an event with win probability {prob}%. Each dollar staked yields ${win} net profit on success or loses the stake on failure. What percentage of wealth maximizes expected log growth?',
                   'Differentiate p log(1 + bf) + (1 − p) log(1 − f) with respect to f.',
                   f'With b = {win} and p = {p}, the maximizing fraction is p − (1 − p)/b. Convert it to a percentage.',
                   100*(p - (1-p)/win))

    yield question('wager-wait', f'Wait for back-to-back wins at {prob}%',
                   'Expected value', 'Hard', 'wagers',
                   setup + 'What is the expected number of wagers to obtain the first two consecutive wins?',
                   'Track the two incomplete states, zero consecutive wins and one consecutive win.',
                   f'Let E be the mean wait from scratch. The wait after one win is 1 + ({1-p})E. Conditioning on the next result and solving gives (1 + {p}) / ({p})².',
                   (1+p)/(p**2))

    yield question('wager-retry', f'Two attempts for a {prob}% opportunity',
                   'Expected value', 'Medium', '$',
                   setup + 'You make a second wager only if you lose the first, then stop regardless of outcome. Find expected total profit.',
                   'A second wager has the same mean profit and occurs with the first-loss probability.',
                   f'The single-wager mean is {edge} dollars. Multiply by 1 + {1-p}, the expected number of attempts.',
                   edge*(2-p))

    yield question('wager-payout', f'Sure payout against a {prob}% chance',
                   'Betting games', 'Hard', '$',
                   f'A contract pays $100 with probability {prob}% and $25 otherwise. A trader values a certain payout x by its square root and ranks risky payouts by expected square root. What certain payout is equivalent to this contract?',
                   'Take the weighted average of the square roots and invert the utility function.',
                   f'The expected utility is 10 × {p} + 5 × {1-p}. Square that sum to recover the dollar amount.',
                   (10*p+5*(1-p))**2)

    yield question('wager-crra', f'Bankroll after two wins and one loss at {prob}%',
                   'Mental math', 'Easy', '$',
                   f'Start with $10,000. Each win increases current wealth by {prob}% and each loss reduces it by {100-prob}%. What is your final wealth after two wins and one loss?',
                   'Apply the growth factor to the balance after each round.',
                   f'The win multiplier is {1+p} and the loss multiplier is {p}. Multiply 10,000 by the square of the win multiplier and by the loss multiplier.',
                   10000*(1+p)**2*p)


def samples(i):
    n = [6, 8, 10, 12, 14, 16, 18, 20][i]
    mean = 20 + 3*i
    missing = 30 + 7*i
    new = 13 + 2*i
    sd = 2+i
    yield question('sample-missing', f'Missing execution time from {n} trades',
                   'Statistics', 'Easy', 'ms',
                   f'The average execution time of {n} trades is {mean} ms. The first {n-1} trades took a combined {n*mean-missing} ms. What was the execution time of the remaining trade?',
                   'Recover total time from the average.',
                   f'Subtract {n*mean-missing} from {n} × {mean} = {n*mean}.',
                   missing)

    yield question('sample-replace', f'Correct a bad reading in a batch of {n}',
                   'Statistics', 'Easy', 'ms',
                   f'The recorded mean latency of {n} messages is {mean} ms. One reading was recorded as {missing} ms but should be {new} ms. Find the corrected mean latency.',
                   'Only the total changes. The sample count stays fixed.',
                   f'The total falls by {missing-new} ms. Subtract {missing-new}/{n} from the reported mean of {mean}.',
                   F(n*mean-missing+new,n))

    yield question('sample-reweight', f'Blend a {n}-trade sample with an overnight batch',
                   'Statistics', 'Medium', 'ms',
                   f'The first {n} trades have mean latency {mean} ms. The next {n//2+1} trades have mean latency {new} ms. Find the overall mean latency.',
                   'Weight each group mean by its number of observations.',
                   f'Combine the two totals {n*mean} and {(n//2+1)*new} ms. Divide by {n+n//2+1}.',
                   F(n*mean+(n//2+1)*new,n+n//2+1))

    yield question('sample-unbiased', f'Sample correction with {n} observations',
                   'Statistics', 'Easy', 'ticks²',
                   f'A desk calculates variance of {n} tick moves by dividing the sum of squared deviations from the sample mean by {n}, obtaining {sd**2} ticks². What variance results from using the unbiased sample denominator?',
                   'Recover the sum of squared deviations, then divide it by n − 1.',
                   f'The sum of squared deviations is {n*sd**2}. Divide by {n-1}.',
                   F(n*sd**2,n-1))

    yield question('sample-update', f'Updated variance after trade {n+1}',
                   'Statistics', 'Hard', 'ticks²',
                   f'The first {n} trades have mean price {mean} ticks and population variance {sd**2} ticks². A price of {new} ticks is appended. Find the new population variance.',
                   'Recover the sum of squares from the old mean and population variance.',
                   f'The new sum of squares is {n} × ({sd**2} + {mean}²) + {new}² = {n*(sd**2+mean**2)+new**2}. Divide by {n+1} and subtract the new mean ({n*mean+new}/{n+1}) squared.',
                   F(n*(sd**2+mean**2)+new**2,n+1) - F(n*mean+new,n+1)**2)

    yield question('sample-split', f'Combine two equal batches of {n} observations',
                   'Statistics', 'Medium', 'ticks²',
                   f'Two batches of {n} observations each have population variance {sd**2} ticks². Their means are {new} and {mean} ticks. What is the population variance of the combined observations?',
                   'Add the common within-group variance to the variance of the two means.',
                   f'The means sit {F(mean-new,2)} ticks on opposite sides of the pooled mean. Add ({F(mean-new,2)})² to {sd**2}.',
                   sd**2 + F(mean-new,2)**2)

    yield question('sample-chebyshev', f'Deviation bound at a scale of {sd} ticks',
                   'Statistics', 'Medium', 'probability',
                   f'A return has mean zero and standard deviation {sd} ticks. What upper bound does Chebyshev’s inequality give on the probability that its magnitude is at least {mean} ticks?',
                   'Divide the variance by the squared threshold.',
                   f'Apply the bound E[X²] / a² with E[X²] = {sd**2} and a = {mean}.',
                   F(sd**2,mean**2))

    yield question('sample-stderr', f'Precision target with {sd}-tick noise',
                   'Statistics', 'Medium', 'samples',
                   f'Independent price errors have standard deviation {sd} ticks. How many samples at minimum give a sample mean with standard deviation at most 0.3 ticks?',
                   'Solve the standard error inequality, then round the count up.',
                   f'The standard error is {sd}/√n. Thus n must be at least ({sd}/0.3)². Round up to a whole sample.',
                   (100*sd**2 + 8)//9)


def regression(i):
    x = i+2
    y = [7, 6, 8, 9, 10, 11, 12, 13][i]
    rho = F([-7, 6, 4, -3, 8, 5, -4, 9][i], 10)
    beta = rho*y/x
    mean_x = 1 + i
    mean_y = 15 + 3*i
    setup = (f'X and Y have means {mean_x} and {mean_y}, standard deviations {x} and {y}, '
             f'and correlation {float(rho)}. ')
    fit = 'Use the least-squares line predicting Y from X with an intercept. '
    yield question('regression-beta', f'Projection slope with correlation {float(rho)}',
                   'Statistics', 'Medium', 'slope',
                   setup + fit + 'Find its slope.',
                   'The slope is covariance divided by predictor variance.',
                   f'Divide ({rho}) × {x} × {y} by {x}².',
                   beta)

    yield question('regression-intercept', f'Regression intercept for predictor mean {mean_x}',
                   'Statistics', 'Medium', 'intercept',
                   setup + fit + 'What is the fitted intercept?',
                   'The fitted line goes through the two means.',
                   f'The slope is ({rho}) × {y}/{x} = {beta}. Subtract {mean_x} times that slope from {mean_y}.',
                   mean_y - mean_x*beta)

    yield question('regression-fitted', f'Forecast at X = {mean_x+2*x}',
                   'Statistics', 'Medium', 'forecast',
                   setup + fit + f'What is the fitted Y value at X = {mean_x+2*x}?',
                   'The predictor is two standard deviations above its mean.',
                   f'The predicted response differs from its mean by two times the correlation in standard deviation units. Compute {mean_y} + 2 × ({rho}) × {y}.',
                   mean_y + 2*rho*y)

    yield question('regression-noise', f'Unexplained variance at response volatility {y}',
                   'Statistics', 'Hard', 'variance',
                   setup + fit + 'What is the variance of its residual?',
                   'The explained fraction of variance is the squared correlation.',
                   f'Multiply the full response variance {y**2} by 1 − ({rho})².',
                   y*y*(1-rho**2))

    yield question('regression-inverse', f'Reverse the regression at correlation {float(rho)}',
                   'Statistics', 'Medium', 'product',
                   setup + 'Fit separate least-squares lines with intercepts predicting X from Y and Y from X. What is the product of the slopes?',
                   'Multiply the slopes keeping track of which standard deviation is in the denominator.',
                   f'The slopes are ({rho}) × {x}/{y} and ({rho}) × {y}/{x}. Their product equals the squared correlation.',
                   rho**2)

    yield question('regression-spread', f'Variance of Y minus twice X with X scale {x}',
                   'Statistics', 'Hard', 'variance',
                   setup + 'Find the variance of Y − 2X.',
                   'The covariance term has weight −4.',
                   f'Use Var(Y) + 4Var(X) − 4Cov(X,Y) = {y**2} + {4*x**2} − 4 × ({rho}) × {x} × {y}.',
                   y**2 + 4*x**2 - 4*rho*x*y)

    yield question('regression-portfolio', f'Minimum-variance weight at X scale {x}',
                   'Statistics', 'Hard', 'weight',
                   setup + 'You can use any real weight w in wX + (1 − w)Y. Which w minimizes variance?',
                   'Expand variance as a quadratic in w and set its derivative to zero.',
                   f'The covariance is {rho*x*y}. The solution is (Var(Y) − Cov(X,Y)) / (Var(X) + Var(Y) − 2Cov(X,Y)). Substitute variances {x**2} and {y**2}.',
                   (y**2 - rho*x*y) / (x**2+y**2 - 2*rho*x*y))


def estimation(i):
    wins = i + 3
    losses = [5, 8, 7, 2, 6, 4, 3, 9][i]
    a = 1 + i%4
    b = 2 + i%3
    n = wins+losses
    A = a+wins
    B = b+losses
    prior = (f'An unknown fill probability p has a Beta({a},{b}) prior. Conditional on p, trials are independent. '
             f'You observe {wins} fills and {losses} misses. ')
    yield question('beta-mean', f'Smoothed rate after {wins} fills and {losses} misses',
                   'Statistics', 'Medium', 'probability',
                   prior + 'Find the posterior predictive probability of a fill on the next attempt.',
                   'Update the two beta parameters separately and take the posterior mean.',
                   f'The posterior is Beta({A},{B}). Its mean is {A}/({A} + {B}).',
                   F(A,A+B))

    yield question('beta-mode', f'Most likely fill rate after {wins} successes',
                   'Statistics', 'Hard', 'probability',
                   prior + 'What is the mode of the posterior for p?',
                   'Maximize the log posterior by setting its derivative to zero.',
                   f'The posterior density is proportional to p^{A-1} × (1 − p)^{B-1}. Its mode is {A-1}/({A-1} + {B-1}).',
                   F(A-1,A+B-2))

    yield question('beta-variance', f'Posterior variance after {wins} successes',
                   'Statistics', 'Hard', 'variance',
                   prior + 'What is the posterior variance of p?',
                   'For a beta posterior with parameter sum s, divide its mean times one minus its mean by s + 1.',
                   f'The updated parameters are {A} and {B}. Evaluate ({A} × {B}) / ({A+B}² × {A+B+1}).',
                   F(A*B,(A+B)**2*(A+B+1)))

    yield question('beta-joint', f'Two future fills after observing {wins} fills',
                   'Statistics', 'Hard', 'probability',
                   prior + 'What is the posterior predictive probability that both of the next two attempts fill?',
                   'Update once more after conditioning on success of the first future attempt.',
                   f'The predictive probability is {A}/{A+B} on the first trial and {A+1}/{A+B+1} on the second given the first succeeded. Multiply.',
                   F(A*(A+1),(A+B)*(A+B+1)))

    yield question('beta-disagreement', f'Opposite future outcomes after {wins} fills',
                   'Statistics', 'Hard', 'probability',
                   prior + 'What is the probability exactly one of the next two attempts fills?',
                   'Calculate fill followed by miss, then use symmetry for the reverse order.',
                   f'The first path has probability ({A}/{A+B}) × ({B}/{A+B+1}). Doubling includes both possible orders.',
                   F(2*A*B,(A+B)*(A+B+1)))

    yield question('bernoulli-likelihood', f'Likelihood ratio with {wins} fills and {losses} misses',
                   'Statistics', 'Medium', 'ratio',
                   f'You observe {wins} fills and {losses} misses on {n} independent quotes with the same fill probability. Find the likelihood at p = 2/3 divided by the likelihood at p = 1/3.',
                   'Each fill multiplies the ratio by two. Each miss divides it by two.',
                   f'The common combinatorial factor cancels from the two likelihoods. Compute 2^{wins} / 2^{losses}.',
                   F(2**wins,2**losses))

    yield question('bernoulli-mle', f'Maximum likelihood with {n} quotes and {wins} fills',
                   'Statistics', 'Easy', 'probability',
                   f'You observe {wins} fills in {n} independent quotes with a common unknown success probability p. What is the maximum likelihood estimate of p?',
                   'For independent Bernoulli trials, the likelihood peaks at the observed success fraction.',
                   f'The log likelihood has derivative {wins}/p − {losses}/(1 − p). Equating to zero gives {wins}/{n}.',
                   F(wins,n))


def series(i):
    n = 5 + i
    lag = 1 + i%3
    c = i+3
    step = i+1
    setup = (f'Independent one-minute returns each have mean zero and variance {c} ticks². '
             f'Sum returns over windows of length {n} minutes. ')
    yield question('sma-cov', f'Covariance of {n}-minute sums at lag {lag}',
                   'Statistics', 'Medium', 'ticks²',
                   setup + f'What is the covariance of two such sums whose starts are {lag} minutes apart?',
                   'Only observations shared by the two windows contribute.',
                   f'The overlap is {n-lag} minutes. Each shared return contributes variance {c} once.',
                   (n-lag)*c)

    yield question('sma-difference', f'Variance of the change in a {n}-minute sum',
                   'Statistics', 'Medium', 'ticks²',
                   setup + f'What is the variance of the difference between two window sums whose starts are {lag} minutes apart?',
                   'Cancel the observations common to both windows.',
                   f'There are {lag} observations exclusive to each window. The {2*lag} surviving independent terms each contribute variance {c}.',
                   2*lag*c)

    yield question('sma-center', f'Center of mass of a {n}-tick moving average',
                   'Statistics', 'Easy', 'ticks',
                   f'A simple moving average equally weights the current observation and the previous {n-1} observations. How old is an observation on average under these weights, measured in ticks?',
                   'Average ages start at zero for the latest observation.',
                   f'The arithmetic sequence of ages from 0 through {n-1} has mean (0 + {n-1}) / 2.',
                   F(n-1,2))

    yield question('sma-lag', f'Trend lag of a {n}-point price average',
                   'Mental math', 'Easy', 'ticks',
                   f'A price rises by {step} ticks every minute. The latest price is 500 ticks. Find the simple average of the latest {n} prices, including the current one.',
                   'Find the oldest price in the window and average the two endpoints.',
                   f'The oldest price is 500 − {n-1} × {step} = {500-(n-1)*step}. Average that with 500.',
                   500 - F((n-1)*step,2))

    alpha = F(i+1,10)
    yield question('ewma-weight', f'Weight of an old observation at {10*(i+1)}% smoothing',
                   'Statistics', 'Medium', 'weight',
                   f'Each update of an exponentially weighted average gives {10*(i+1)}% weight to the latest price and the rest to the previous average. What coefficient does a price observed {lag} updates ago have in today’s average?',
                   'Start with the new-price weight and decay it once for each later update.',
                   f'The initial weight {alpha} is multiplied by {1-alpha} exactly {lag} times.',
                   alpha*(1-alpha)**lag)

    yield question('ewma-noise', f'Filter variance with {10*(i+1)}% weight on new data',
                   'Statistics', 'Hard', 'ticks²',
                   f'Independent observations have variance {c} ticks². A stationary exponentially weighted average puts {10*(i+1)}% weight on each new observation and the rest on the preceding average. Find its variance.',
                   'Write the variance recursion. At stationarity the variance is identical on both sides.',
                   f'For a = {alpha}, solve V = a² × {c} + (1 − a)² V. This simplifies to {c}a / (2 − a).',
                   c*alpha/(2-alpha))

    yield question('ar-forecast', f'Conditional forecast with coefficient {float(alpha)}',
                   'Stochastic processes', 'Medium', 'ticks',
                   f'A mean-reverting signal has long-run level 50 ticks. Each minute its deviation from 50 is multiplied by {float(alpha)}, then an independent zero-mean shock is added. Its current value is {50+c}. Find its expected value after {lag+1} minutes.',
                   'Iterate the deviation from the long-run level, then add the level back.',
                   f'The mean shock is zero at every step. Starting from deviation {c}, the forecast is 50 + {c} × ({alpha})^{lag+1}.',
                   50+c*alpha**(lag+1))


def arithmetic(i):
    a = [97, 49, 102, 78, 113, 96, 125, 205][i]
    b = [93, 51, 98, 82, 107, 104, 115, 195][i]
    center = (a+b)//2
    gap = (a-b)//2
    yield question('difference-of-squares', f'Multiply {a} by {b} mentally',
                   'Mental math', 'Easy', 'product',
                   f'A desk owns {a} equal blocks of {b} contracts each. How many contracts does it own?',
                   'Write the two factors as equal offsets from their midpoint.',
                   f'Use the difference of squares. The factors straddle {center}, giving {center}² − {abs(gap)}².',
                   a*b)

    x = 5*(i+2)
    yield question('symmetric-return', f'Up and down by {x}%',
                   'Mental math', 'Easy', '%',
                   f'An asset rises by {x}% then falls by {x}% of its new value. What percentage of its original price has it lost overall?',
                   'Multiply the two gross return factors, then take the shortfall from one.',
                   f'The cross terms cancel in (1 + {x}/100)(1 − {x}/100). The percentage loss is {x}² / 100.',
                   F(x*x,100))

    yield question('recover-return', f'Break even after a {x}% loss',
                   'Mental math', 'Easy', 'multiplier',
                   f'A position loses {x}% of its value. By what factor must the remaining value be multiplied to recover the original amount?',
                   'A return to the original level needs the reciprocal of the surviving fraction.',
                   f'For each $100 invested, ${100-x} remains. Divide 100 by {100-x}.',
                   F(100,100-x))

    yield question('cross-rate', f'Convert through an intermediate quote of {a}',
                   'Mental math', 'Medium', 'units',
                   f'One unit of currency A buys {a} units of B. One unit of currency C buys {b} units of B. With no spread, how many units of C can you buy for 10 units of A?',
                   'Convert A into B first and then divide by the B price of C.',
                   f'Ten A buys {10*a} B. Divide that by {b} B per C.',
                   F(10*a,b))

    yield question('harmonic-buy', f'Equal-dollar purchases at ${a} and ${b}',
                   'Mental math', 'Medium', '$',
                   f'You spend the same dollar amount buying shares at ${a} and at ${b}. Fractional shares are allowed. What is the average cost per share across both purchases?',
                   'Divide total spending by the number of shares purchased.',
                   f'For $1 at each price, you obtain 1/{a} + 1/{b} shares. Divide $2 by that number.',
                   F(2*a*b,a+b))

    spread = i+1
    yield question('reverse-bps', f'Infer notional from {spread} bps',
                   'Mental math', 'Easy', '$',
                   f'An exchange charges a fee of {spread} bps on each trade’s notional. The fee on one trade is ${a}. What was its notional?',
                   'One basis point is one ten-thousandth of the traded amount.',
                   f'The charge is {spread}/10,000 times the notional. Multiply {a} by 10,000 and divide by {spread}.',
                   F(10000*a,spread))

    yield question('split-fees', f'Fee threshold with a ${b} minimum',
                   'Mental math', 'Medium', 'shares',
                   f'A broker charges the greater of ${b} and a variable fee of {spread}¢ per share. What is the smallest whole number of shares for which the variable fee strictly exceeds the minimum?',
                   'Find the largest count still at the minimum, then add one.',
                   f'Convert the minimum to {100*b} cents. Take the integer part of {100*b}/{spread}, then add 1 even when the division is exact.',
                   100*b//spread+1)

    yield question('smoothed-return', f'Annual growth from ${a*a} to ${b*b}',
                   'Mental math', 'Medium', 'factor',
                   f'A fund moves from ${a*a} to ${b*b} in two years with no cash flows. What constant annual growth factor would give this same result over two years?',
                   'Look for perfect squares in the ratio of final to initial wealth.',
                   f'The two-year multiplier is {b}²/{a}². Take its positive square root.',
                   F(b,a))

    yield question('ticket-packing', f'Pack {a*b} shares in lots of {x}',
                   'Mental math', 'Easy', 'shares',
                   f'You have {a*b} shares to sell in full lots of {x} shares. After selling as many full lots as possible, how many shares remain?',
                   'Compute the remainder on division by the lot size.',
                   f'You can sell {a*b//x} lots, or {a*b//x*x} shares. Subtract this from {a*b}.',
                   (a*b)%x)


def puzzles(i):
    n = [20, 42, 72, 110, 156, 210, 272, 342][i]
    k = i+4
    yield question('scale-balance', f'Weigh {n} coins to find a heavier one',
                   'Logic puzzles', 'Medium', 'weighings',
                   f'Exactly one of {n} identical-looking coins is heavier than all the others. You have a two-pan balance with three outcomes and may adapt each weighing. What is the minimum number of weighings that guarantees identification?',
                   'Each weighing can distinguish three groups. Compare two groups of equal size, leaving a third off the scale.',
                   f'The smallest integer m with 3^m ≥ {n} is necessary. Nearly equal thirds at each step achieve it, with the two equal groups on the pans.',
                   next(j for j in range(10) if 3**j >= n))

    yield question('lights', f'Open lockers after {n} passes',
                   'Logic puzzles', 'Medium', 'lockers',
                   f'All {n} lockers are initially shut. On pass j, toggle every locker numbered by a multiple of j. Run passes 1 through {n}. How many lockers end open?',
                   'The number of toggles on a locker is its number of positive divisors.',
                   f'Divisors come in pairs except at perfect squares. The largest square at most {n} is {k*k}. Count the squares from 1² through {k}².',
                   k)

    yield question('pigeonhole', f'Guarantee a minimum count on one of {k} feeds',
                   'Logic puzzles', 'Easy', 'samples',
                   f'A logger receives messages from {k} possible feeds. How many messages are needed to guarantee at least {k+1} messages from a single feed, regardless of arrival order?',
                   'Maximize the message count while keeping every feed below the target.',
                   f'Each of {k} feeds can contribute {k} messages without reaching the target. One more forces a feed over that limit.',
                   k*k+1)

    yield question('tournament', f'Find a winner among {n} models',
                   'Logic puzzles', 'Easy', 'comparisons',
                   f'You have {n} models with distinct fixed scores hidden from view. Each comparison tells you which of two scores is higher. What is the fewest comparisons sufficient in the worst case to find the highest score?',
                   'Every model except the best must lose at least one comparison.',
                   f'Each comparison eliminates one contender. A running champion eliminates all {n-1} others with exactly one comparison per challenger.',
                   n-1)

    yield question('two-eggs', f'Two probes for {n} stress levels',
                   'Logic puzzles', 'Hard', 'tests',
                   f'Two identical probes fail permanently at every level above an unknown threshold and survive below or at it. The threshold is an integer from 0 to {n}. What is the minimum worst-case number of tests needed to identify it using levels 1 through {n}?',
                   'With m tests left, space the next first-probe test m levels above the last safe level.',
                   f'A failure permits a linear scan of the lower m−1 levels. Otherwise, decrease the next step by one. The smallest m with m(m+1)/2 ≥ {n} is sufficient and necessary.',
                   next(j for j in range(n+1) if j*(j+1)//2 >= n))

    yield question('subset-pool', f'Find one bad file among {n}',
                   'Logic puzzles', 'Medium', 'tests',
                   f'Exactly one of {n} log files is corrupt. A pooled test on any subset reveals whether that subset contains the corrupt file. You must choose all tests in advance. What is the minimum number of tests guaranteeing identification?',
                   'Assign each file a unique binary pattern of tests in which to include it.',
                   f'With m tests there are 2^m outcome patterns, including all zeros. Pick the smallest m with 2^m ≥ {n}.',
                   (n-1).bit_length())

    yield question('factor-rectangle', f'Cut a {k} by {k+1} sheet into units',
                   'Logic puzzles', 'Easy', 'cuts',
                   f'A sheet consists of {k} by {k+1} unit squares. Each cut splits a single piece into two along a grid line. Pieces may never be stacked. How many cuts are needed to separate all squares?',
                   'Track the number of pieces produced after each cut.',
                   f'There are {n} target pieces. Each cut increases the count by exactly one from its initial value of one.',
                   n-1)

    yield question('alive-leaders', f'Second-highest score among {2**k} strategies',
                   'Logic puzzles', 'Hard', 'comparisons',
                   f'Among {2**k} strategies with distinct scores, a head-to-head comparison reveals the better one. What is the minimum worst-case number of comparisons to determine the top two in rank order?',
                   'In a balanced knockout, the second-best strategy must have lost directly to the winner.',
                   f'Finding the winner takes {2**k-1} matches. A balanced bracket leaves {k} direct losers to compare. This is optimal since an adversary can force the winner to beat at least {k} previously undefeated opponents. Add {k-1} comparisons.',
                   2**k+k-2)


def clocks(i):
    a = [6, 8, 9, 12, 15, 16, 18, 21][i]
    b = [8, 12, 15, 18, 20, 24, 30, 35][i]
    cutoff = 600 + 40*i
    yield question('clock-first', f'Resynchronize {a} ms and {b} ms clocks',
                   'Logic puzzles', 'Easy', 'ms',
                   f'Two feeds publish every {a} ms and {b} ms, respectively. Both publish now. How many milliseconds until they next publish together?',
                   'The next shared event occurs at the least common multiple.',
                   f'The greatest common divisor is {gcd(a,b)}. Divide the product {a*b} by that common divisor.',
                   lcm(a,b))

    yield question('clock-union', f'Distinct publication times before {cutoff} ms',
                   'Logic puzzles', 'Medium', 'timestamps',
                   f'Two feeds publish every {a} ms and {b} ms, starting together at zero. How many distinct publication timestamps are strictly between 0 and {cutoff} ms?',
                   'Count positive multiples of each period up to the final eligible millisecond, then remove overlaps.',
                   f'Count {(cutoff-1)//a} and {(cutoff-1)//b} timestamps. Subtract the {(cutoff-1)//lcm(a,b)} common multiples of {lcm(a,b)}.',
                   (cutoff-1)//a + (cutoff-1)//b - (cutoff-1)//lcm(a,b))

    yield question('clock-random-delay', f'Random wait at a {b} ms publishing interval',
                   'Expected value', 'Easy', 'ms',
                   f'A server publishes once every {b} ms. A reader arrives at a continuous uniformly random phase within a period. What is the expected wait to the next publication?',
                   'The residual waiting time has the same distribution as the phase.',
                   f'The mean of a uniform wait between zero and {b} is the midpoint of the interval.',
                   F(b,2))

    yield question('clock-race', f'Faster source race over {a} ms and {b} ms',
                   'Probability', 'Medium', 'probability',
                   f'Quotes arrive with independent delays uniformly distributed over [0, {a}] ms for A and [0, {b}] ms for B. What is the probability A arrives earlier?',
                   'Condition on the delay from A and average over that delay.',
                   f'At time t from A, B is still pending with probability 1 − t/{b}. Replace t by its mean {a}/2 in this linear function.',
                   1-F(a,2*b))

    yield question('clock-min', f'Expected first response from {a} ms and {b} ms sources',
                   'Expected value', 'Hard', 'ms',
                   f'Two independent quote delays are continuous uniform on [0, {a}] ms and [0, {b}] ms. If you take the first response, what is the expected wait?',
                   'Integrate the probability both delays exceed t from zero to the smaller upper limit.',
                   f'The survival function is (1 − t/{a})(1 − t/{b}) for 0 ≤ t ≤ {a}. Its integral over that range simplifies to {a}/2 − {a}²/(6 × {b}).',
                   F(a,2) - F(a*a,6*b))

    yield question('clock-overlap', f'Overlapping publications within {a} ms',
                   'Probability', 'Medium', 'probability',
                   f'Two publication times are independent continuous uniform draws on [0, {b}] ms. What is the probability that they differ by at most {a} ms?',
                   'The excluded area consists of two identical triangles in a square.',
                   f'The two triangles together have area ({b} − {a})². Divide by {b}² and subtract from one.',
                   1-F((b-a)**2,b*b))

    yield question('clock-catch', f'Threshold crossing in a {b} ms interval',
                   'Probability', 'Medium', 'probability',
                   f'Two independent responses arrive uniformly over the continuous interval [0, {b}] ms. Exactly one arrived by {a} ms. Given this information, what is the probability the earlier response arrived by 2 ms?',
                   'The earlier response is uniformly distributed over the first subinterval conditional on one response there.',
                   f'Of the {a} ms available to the earlier response, 2 ms meet the criterion. The other response is independently restricted to the later interval.',
                   F(2,a))


def cards(i):
    ranks = 6+i
    n = 4*ranks
    setup = f'A deck holds one card for each combination of {ranks} distinct ranks and four suits. Draw a uniform hand of five cards without replacement. '
    yield question('cards-flush', f'Flushes with {ranks} ranks',
                   'Combinatorics', 'Easy', 'hands',
                   setup + 'How many hands have all five cards in the same suit, including hands with consecutive ranks?',
                   'Choose a suit and then choose the ranks.',
                   f'Any of four suits works with each of C({ranks},5) rank sets.',
                   4*comb(ranks,5))

    yield question('cards-pair', f'Exactly one pair in a {n}-card deck',
                   'Combinatorics', 'Medium', 'hands',
                   setup + 'How many hands have rank multiplicities 2, 1, 1, 1?',
                   'Choose a pair, then three different ranks and one suit for each.',
                   f'Multiply {ranks} pair ranks by C(4,2) choices of suits, C({ranks-1},3) singleton rank sets and 4³ suit choices.',
                   ranks*6*comb(ranks-1,3)*64)

    yield question('cards-full', f'Full houses in a {n}-card deck',
                   'Combinatorics', 'Medium', 'probability',
                   setup + 'What is the probability of a full house, meaning three cards of one rank plus two of another?',
                   'The triple rank and the pair rank have different roles.',
                   f'There are {ranks} × {ranks-1} choices of ranks and 4 × 6 suit patterns per choice. Divide by C({n},5).',
                   F(ranks*(ranks-1)*24,comb(n,5)))

    yield question('cards-two-pair', f'Two pairs from {ranks} ranks',
                   'Combinatorics', 'Medium', 'hands',
                   setup + 'How many hands have exactly two pairs and one card of a third rank?',
                   'Choose the two pair ranks as an unordered set.',
                   f'The pairs contribute C({ranks},2) × 6² choices. The singleton has {ranks-2} available ranks and four suits.',
                   comb(ranks,2)*36*(ranks-2)*4)

    yield question('cards-suits', f'See every suit in a {n}-card deck',
                   'Combinatorics', 'Hard', 'hands',
                   setup + 'How many hands contain all four suits?',
                   'One suit appears twice and the other three each appear once.',
                   f'Choose the doubled suit in four ways, then C({ranks},2) cards in it. Each other suit gives {ranks} choices.',
                   4*comb(ranks,2)*ranks**3)

    yield question('cards-neighbors', f'Consecutive ranks from {n} cards',
                   'Combinatorics', 'Medium', 'hands',
                   setup + f'Ranks run from 1 to {ranks} without wraparound. How many hands have five consecutive ranks but use at least two suits?',
                   'Count the possible first ranks and discard single-suit assignments.',
                   f'The first rank has {ranks-4} choices. Each sequence has 4⁵ − 4 allowed suit patterns.',
                   (ranks-4)*(4**5-4))

    yield question('cards-pairs-count', f'Matching rank pairs from {n} cards',
                   'Expected value', 'Medium', 'pairs',
                   setup + 'Count all unordered pairs of cards in the hand that share a rank. Three cards of one rank contribute three pairs. Find the expected count.',
                   'For any two drawn cards, three of the remaining cards match the first.',
                   f'Each of C(5,2) unordered pairs matches with probability 3/{n-1}. Sum these ten expectations.',
                   F(30,n-1))

    yield question('cards-diversity', f'Distinct ranks in a hand from {n} cards',
                   'Expected value', 'Medium', 'ranks',
                   setup + 'What is the expected number of distinct ranks in the hand?',
                   'Find the probability a specific rank never appears.',
                   f'Skipping one rank leaves {n-4} eligible cards. Multiply 1 − C({n-4},5)/C({n},5) by {ranks}.',
                   ranks*(1 - F(comb(n-4,5),comb(n,5))))


def paths(i):
    n = i+3
    m = n+2
    rows = n+1
    cols = m+1
    x = m//2
    y = n//2
    setup = f'Move from (0,0) to ({m},{n}) using steps of one unit right or up. '
    yield question('grid-walk', f'Monotone paths to ({m},{n})',
                   'Combinatorics', 'Easy', 'paths',
                   setup + 'How many paths are possible?',
                   'Choose which moves are vertical.',
                   f'There are {m+n} moves. Pick {n} positions for the up steps, giving C({m+n},{n}).',
                   comb(m+n,n))

    through = comb(x+y,x)*comb(m+n-x-y,n-y)
    yield question('grid-block', f'A blocked path to ({m},{n})',
                   'Combinatorics', 'Medium', 'paths',
                   setup + f'How many paths avoid the blocked node ({x},{y})?',
                   'Count all routes, then subtract routes through the blocked node.',
                   f'The blocked node lies on C({x+y},{x}) × C({m+n-x-y},{n-y}) = {through} paths. Subtract those from {comb(m+n,n)}.',
                   comb(m+n,n)-through)

    yield question('grid-first', f'First turn on the way to ({m},{n})',
                   'Probability', 'Medium', 'probability',
                   setup + 'Choose a path uniformly from all such paths. What is the probability the first two steps point in different directions?',
                   'Read the steps as a random shuffle of the two move types.',
                   f'The two possible initial orders are equally likely, each with probability ({m}/{m+n}) × ({n}/{m+n-1}).',
                   F(2*m*n,(m+n)*(m+n-1)))

    yield question('grid-diagonal', f'Stay below the diagonal for {2*n} moves',
                   'Combinatorics', 'Hard', 'paths',
                   f'Move from (0,0) to ({n},{n}) by unit steps right or up. How many paths maintain y ≤ x throughout?',
                   'Reflect the prefix up to the first violation of the diagonal constraint.',
                   f'Reflection maps violating paths to paths with {n+1} right steps. Subtract C({2*n},{n+1}) from C({2*n},{n}).',
                   comb(2*n,n)-comb(2*n,n+1))

    yield question('grid-turns', f'Exactly three turns on the way to ({m},{n})',
                   'Combinatorics', 'Medium', 'paths',
                   setup + 'How many routes change direction exactly three times?',
                   'Each direction occurs in two nonempty runs.',
                   f'Choose the initial direction, split {m} right moves at one of {m-1} gaps, and split {n} up moves at one of {n-1} gaps. Multiply the three counts.',
                   2*(m-1)*(n-1))

    yield question('grid-rectangles', f'Rectangles in a {m} by {n} grid',
                   'Logic puzzles', 'Medium', 'rectangles',
                   f'A rectangular grid contains {m} columns and {n} rows of unit cells. How many axis-aligned rectangles have all four sides on grid lines?',
                   'Choose two boundaries in each dimension.',
                   f'There are {rows} horizontal and {cols} vertical lines. Multiply C({rows},2) by C({cols},2).',
                   comb(rows,2)*comb(cols,2))

    yield question('grid-squares', f'Squares in a {m} by {n} grid',
                   'Logic puzzles', 'Medium', 'squares',
                   f'A board has {m} columns and {n} rows of unit cells. How many axis-aligned squares of any size have all corners on grid intersections?',
                   'Count placements for each possible side length.',
                   f'A side of length j has ({cols} − j) × ({rows} − j) placements. Sum for j from 1 through {n}.',
                   sum((rows-j)*(cols-j) for j in range(1,n+1)))

    yield question('grid-domino', f'Domino tilings of a 2 by {m} board',
                   'Logic puzzles', 'Medium', 'tilings',
                   f'How many ways can identical 1 by 2 dominoes tile a 2 by {m} rectangle with no gaps or overlaps? Rotating a domino is allowed. Count reflected layouts separately if their placements differ.',
                   'The leftmost column has either one vertical domino or the ends of two horizontal dominoes.',
                   f'The counts for widths 0 and 1 are both 1. At every later width add the preceding two counts until width {m}.',
                   sum(comb(m-j,j) for j in range(m//2+1)))


def uniform_values(i):
    n = 3+i
    cap = [15, 20, 24, 30, 35, 45, 50, 60][i]
    k = 2 + i//2
    setup = f'Each of {n} independent quotes is uniformly distributed over the continuous interval [0, {cap}]. '
    yield question('uniform-max', f'Expected highest price among {n} quotes',
                   'Expected value', 'Medium', 'ticks',
                   setup + 'What is the expected maximum price?',
                   'The chance the maximum is below x is the chance that every observation is below x.',
                   f'Integrating 1 − (x/{cap})^{n} from zero to {cap} gives {cap} × {n}/{n+1}.',
                   F(n*cap,n+1))

    yield question('uniform-range', f'Range of {n} independent prices',
                   'Expected value', 'Medium', 'ticks',
                   setup + 'Find the expected difference between the largest and smallest quotes.',
                   'The ordered sample splits the interval into exchangeable gaps including the two outer gaps.',
                   f'The range spans {n-1} of the {n+1} gaps, each with mean {cap}/{n+1}.',
                   F((n-1)*cap,n+1))

    yield question('uniform-ordered', f'Quote number {k} among {n} sorted prices',
                   'Expected value', 'Medium', 'ticks',
                   setup + f'What is the expected value of item {k} in ascending price order, counting from 1?',
                   'Use the expected lengths of gaps between successive ordered quotes.',
                   f'The ordered quote spans {k} of the {n+1} exchangeable gaps in the interval. Multiply {k} by {cap}/{n+1}.',
                   F(k*cap,n+1))

    yield question('uniform-tail', f'Top quote above the midpoint among {n}',
                   'Probability', 'Easy', 'probability',
                   setup + f'What is the probability that the maximum exceeds {cap/2}?',
                   'Evaluate the probability that all quotes are in the bottom half.',
                   f'The probability all quotes lie below the midpoint is (1/2)^{n}. Take the complement.',
                   1-F(1,2**n))

    yield question('uniform-sum', f'Quotes below a total budget of {cap}',
                   'Probability', 'Hard', 'probability',
                   setup + f'What is the probability that their sum is at most {cap}?',
                   'Scale each quote by the upper endpoint. The target set is a simplex in the unit cube.',
                   f'The region of nonnegative coordinates with sum at most 1 has volume 1/{n}! by successive integration. The unit cube has volume 1.',
                   F(1,factorial(n)))

    yield question('uniform-spacing', f'Smallest gap among {n} quotes and the bounds',
                   'Expected value', 'Hard', 'ticks',
                   setup + 'Add both endpoints to the sorted quotes. Find the expected smallest gap between consecutive values.',
                   'If all gaps exceed t, subtract t from each gap and compute the remaining simplex volume.',
                   f'The survival probability for the smallest gap is (1 − {n+1}t/{cap})^{n} for 0 ≤ t ≤ {cap}/{n+1}. Its integral is {cap}/{n+1}².',
                   F(cap,(n+1)**2))

    yield question('uniform-min-var', f'Variance of the best ask among {n} quotes',
                   'Statistics', 'Hard', 'ticks²',
                   setup + 'What is the variance of the smallest price?',
                   'The minimum divided by the upper endpoint has a Beta(1,n) distribution.',
                   f'The scaled variance is {n}/({n+1}² × {n+2}). Multiply by {cap}² to return to the original scale.',
                   F(n*cap**2,(n+1)**2*(n+2)))

    yield question('uniform-tail-gap', f'Gap between the top two of {n} quotes',
                   'Probability', 'Hard', 'probability',
                   setup + f'What is the probability that the two largest quotes differ by at least {cap/5}?',
                   'Every spacing has the same marginal distribution as the gap from zero to the smallest quote.',
                   f'All {n} draws must exceed a fifth of the interval for the first gap to clear that amount. The probability for any particular gap is therefore (4/5)^{n}.',
                   F(4,5)**n)


def collecting(i):
    n = 5+i
    k = 2 + i//2
    setup = f'Each incoming trade independently belongs to one of {n} symbols, with equal probabilities. '
    yield question('coupon-time', f'Watch until all {n} symbols trade',
                   'Expected value', 'Medium', 'trades',
                   setup + 'Starting with no observations, how many trades do you expect to observe before seeing all symbols at least once, including the final trade?',
                   'Break the process into waits for the next unseen symbol.',
                   f'With j symbols unseen, the expected wait is {n}/j. Sum over j = 1 through {n}.',
                   sum(F(n,j) for j in range(1,n+1)))

    yield question('coupon-time-var', f'Dispersion of the wait for all {n} symbols',
                   'Statistics', 'Hard', 'trades²',
                   setup + 'Find the variance of the number of trades required to see every symbol at least once, starting from scratch.',
                   'Waits between successive new symbols are independent geometric variables.',
                   f'With j symbols unseen, the success probability is j/{n}. The variance of that stage is {n}({n} − j)/j². Sum over j = 1 through {n}.',
                   sum(F(n*(n-j),j*j) for j in range(1,n+1)))

    yield question('coupon-distinct', f'No repeats in the first {k+1} of {n} symbols',
                   'Probability', 'Medium', 'probability',
                   setup + f'What is the probability that the first {k+1} trades all have distinct symbols?',
                   'Count ordered draws with no repetition and divide by all ordered draws.',
                   f'The number of choices falls from {n} to {n-k}. Their product is {perm(n,k+1)}. Divide by {n}^{k+1}.',
                   F(perm(n,k+1),n**(k+1)))

    yield question('coupon-repeat', f'Time to the first repeat among {n} symbols',
                   'Expected value', 'Hard', 'trades',
                   setup + 'Starting with an empty log, find the expected trade count up to and including the first repeated symbol.',
                   'Sum tail probabilities for the waiting time. Surviving j observations means the first j symbols differ.',
                   f'For j = 0 through {n}, the probability of surviving j trades is {n}! / (({n} − j)! × {n}^j). Add these probabilities.',
                   sum(F(perm(n,j),n**j) for j in range(n+1)))

    yield question('coupon-roles', f'First two new names from {n} symbols',
                   'Probability', 'Medium', 'probability',
                   setup + 'Pick two specific symbols A and B in advance. What is the chance that A and B, in either order, are the first two distinct symbols to appear?',
                   'The order of first appearances is a uniform permutation.',
                   f'All C({n},2) possible sets for the first two distinct names are equally probable, and only one is the target.',
                   F(1,comb(n,2)))

    yield question('coupon-alternate', f'No adjacent repeats in {n} trades',
                   'Probability', 'Easy', 'probability',
                   setup + f'What is the probability that no two consecutive trades have the same symbol among the first {n} trades?',
                   'Each new trade must avoid the previous symbol only.',
                   f'The first symbol is unrestricted. Each of the following {n-1} choices has probability {n-1}/{n} of avoiding its predecessor. Multiply.',
                   F(n-1,n)**(n-1))

    yield question('coupon-burst', f'One symbol dominates {n} trades',
                   'Probability', 'Medium', 'probability',
                   setup + f'What is the probability that a single symbol appears exactly {n-1} times among the first {n} trades?',
                   'Pick the dominant symbol, the position of the exception and its name.',
                   f'There are {n} × {n} × {n-1} eligible ordered strings out of {n}^{n}.',
                   F(n*n*(n-1),n**n))

    yield question('coupon-cover', f'One repeated name while covering {n} symbols',
                   'Combinatorics', 'Medium', 'sequences',
                   setup + f'How many sequences of the first {n+1} symbol labels contain all {n} names?',
                   'Exactly one name must occur twice.',
                   f'Choose the repeated name in {n} ways and order the multiset in {n+1}! / 2 ways. Multiply.',
                   n*factorial(n+1)//2)


def binary_strings(i):
    n = i+6
    k = 2+i//2
    setup = f'A feed status word consists of {n} bits. '
    yield question('bits-even', f'Even parity in a {n}-bit word',
                   'Combinatorics', 'Easy', 'words',
                   setup + 'How many words have even parity, meaning an even number of ones?',
                   'Pick any initial bits and set the last to enforce the required parity.',
                   f'Every choice of the first {n-1} bits determines exactly one final bit, giving 2^{n-1} choices.',
                   2**(n-1))

    yield question('bits-flips', f'At most {k} changes in a {n}-bit word',
                   'Combinatorics', 'Medium', 'words',
                   setup + f'A receiver can flip up to {k} distinct bits of a fixed word. How many different words can it produce, including the original?',
                   'Each distinct set of changed positions gives a unique result.',
                   f'For j changes there are C({n},j) choices. Sum from j = 0 through {k}.',
                   sum(comb(n,j) for j in range(k+1)))

    yield question('bits-mirror', f'Mirrored flags with {n} bits',
                   'Combinatorics', 'Easy', 'words',
                   setup + 'How many words are unchanged if read from right to left?',
                   'The left half fixes the matching right half. A middle bit can be chosen freely.',
                   f'There are {(n+1)//2} independent bit choices. Raise two to that power.',
                   2**((n+1)//2))

    yield question('bits-group', f'One block of active flags among {n}',
                   'Combinatorics', 'Easy', 'words',
                   setup + 'How many words have exactly one nonempty contiguous run of ones, with all other bits zero?',
                   'Choose the first and last active positions, allowing them to be equal.',
                   f'There are {n} one-bit runs plus C({n},2) runs with distinct endpoints.',
                   n+comb(n,2))

    yield question('bits-k-runs', f'Exactly {k} active blocks among {n} bits',
                   'Combinatorics', 'Hard', 'words',
                   setup + f'How many words have exactly {k} maximal nonempty runs of ones, separated by one or more zero bits?',
                   'Mark both boundaries of every active block in the gaps including the outer ends.',
                   f'Choose {2*k} distinct boundaries among the {n+1} gaps. Reading them in order alternately starts and ends an active block.',
                   comb(n+1,2*k))

    yield question('bits-disjoint', f'Disjoint flags in two {n}-bit words',
                   'Combinatorics', 'Medium', 'pairs',
                   setup + 'How many ordered pairs of status words never have a one at the same position?',
                   'At each position, exclude the pair 11.',
                   f'Each of the {n} positions independently allows three pairs, 00, 01 and 10. Multiply the {n} factors.',
                   3**n)

    yield question('bits-fixed', f'Common signals in {n} bit positions',
                   'Combinatorics', 'Hard', 'pairs',
                   setup + f'How many ordered pairs of words have both bits equal to one at exactly {k} positions?',
                   'Fix the shared positions. The remaining positions can each take three states.',
                   f'Choose the {k} shared positions in C({n},{k}) ways. Fill each of the other {n-k} positions with 00, 01 or 10.',
                   comb(n,k)*3**(n-k))

    yield question('bits-rightmost', f'Expected trailing zeros in {n} bits',
                   'Expected value', 'Medium', 'bits',
                   setup + f'Each bit is an independent fair draw. How many trailing zero bits are expected? Count the all-zero word as having {n} trailing zeros.',
                   'For nonnegative integer counts, sum the probabilities of reaching each positive level.',
                   f'The probability of at least j trailing zeros is 1/2^j. Sum from j = 1 to {n}.',
                   1-F(1,2**n))


def games(i):
    a = i+2
    b = [5, 7, 3, 6, 8, 4, 5, 11][i]
    c = [1, 2, 5, 3, 2, 1, 4, 5][i]
    setup = (f'In a simultaneous zero-sum game the row player earns ${a} on top-left and ${b} on bottom-right. '
             'The other two outcomes pay zero. The row player maximizes the payoff and the column player minimizes it. ')

    yield question('game-mix', f'Mix against diagonal payoffs of ${a} and ${b}',
                   'Betting games', 'Medium', 'probability',
                   setup + 'What probability should the row player assign to the top row at equilibrium?',
                   'Choose the row mixture to give both pure columns the same expected payoff.',
                   f'With probability p on top, solve {a}p = {b}(1 − p).',
                   F(b,a+b))

    yield question('game-value', f'Value of the ${a} and ${b} coordination game',
                   'Betting games', 'Medium', '$',
                   setup + 'What is the equilibrium expected payoff to the row player?',
                   'The optimal mixture equalizes the expected payoff against either column.',
                   f'Playing top with probability {b}/{a+b} equalizes the columns. Multiply that probability by ${a} to get the payoff against left.',
                   F(a*b,a+b))

    yield question('game-exploit', f'Exploit a known mix with jackpot ${a}',
                   'Betting games', 'Easy', '$',
                   setup + 'The column player instead commits to choosing left with probability 1/3. What is the largest expected payoff the row player can achieve?',
                   'A fixed opponent mixture allows you to choose the better pure response.',
                   f'Top earns ${a}/3 in expectation, while bottom earns ${2*b}/3. Take the larger amount.',
                   F(max(a,2*b),3))

    n = 10 + 3*i
    yield question('game-take', f'Win the last token from a pile of {n}',
                   'Logic puzzles', 'Medium', 'tokens',
                   f'Two players alternate removing 1 through {a} tokens from a pile of {n+a-(n+a)%(a+1)+c%a+1} tokens. Taking the last token wins. How many should the first player take to guarantee victory against perfect play?',
                   'Leave a multiple of one more than the largest legal removal.',
                   f'Reply to every removal x by taking {a+1} − x. For this strategy to work from the first move, remove the starting count modulo {a+1}.',
                   c%a+1)

    p = F(a, a+b)
    q = F(c, b+c)
    race = (f'A and B take alternating shots, starting with A. Each attempt independently succeeds with '
            f'probability {p} for A and {q} for B. The first success ends the game. ')
    yield question('game-first', f'First-mover advantage at success rate {p}',
                   'Betting games', 'Medium', 'probability',
                   race + 'What is the probability A wins?',
                   'The game restarts if both miss in a round.',
                   f'The probability W solves W = {p} + ({1-p})({1-q})W. Divide {p} by one minus the restart probability.',
                   p/(1-(1-p)*(1-q)))

    yield question('game-duration', f'Alternating shots with second-player chance {q} and first {p}',
                   'Expected value', 'Hard', 'shots',
                   race + 'How many shots are expected in total, counting the winning shot?',
                   'A always takes one shot. B shoots only if A misses, and the process restarts after two misses.',
                   f'The mean T satisfies T = 1 + {1-p} + ({1-p})({1-q})T. Solve for T.',
                   (2-p)/(1-(1-p)*(1-q)))

    yield question('game-entry', f'Pay to move first with hit rate {p}',
                   'Betting games', 'Hard', '$',
                   race + 'The winner earns $10, the loser zero. How much more is going first worth to A in expected dollars compared with letting B go first, keeping both hit rates fixed?',
                   'A wins as second player only if B misses the opening shot, after which A plays first.',
                   f'When moving first, A wins with probability ({p}) / (1 − ({1-p})({1-q})). Multiply by B’s hit probability {q} and the $10 prize to find the difference.',
                   10*p*q/(1-(1-p)*(1-q)))

    yield question('game-threshold', f'Bidding against a random valuation up to ${10*a}',
                   'Betting games', 'Hard', '$',
                   f'Your value for an asset is ${10*a}. A competing sealed bid is continuous uniform from zero to ${10*a}. Highest bid wins and pays its own bid. Which bid maximizes your expected profit?',
                   'Multiply the win probability by the profit when winning.',
                   f'At bid x the expected profit is x({10*a} − x)/{10*a}. The vertex of this concave quadratic is halfway between its roots.',
                   5*a)


def variants():
    families = (
        dice, draws, coins, queues, allocations, signals, regimes, races, bankroll, wagers, samples,
        regression, estimation, series, arithmetic, puzzles, clocks, cards, paths, uniform_values,
        collecting, binary_strings, games,
    )
    for variant in range(6):
        # Round-robin topics so the numbered bank mixes different kinds of practice.
        groups = [list(family(variant)) for family in families]
        batch = [group[step] for step in range(max(map(len, groups))) for group in groups if step < len(group)]
        for code, exercise, answer in batch:
            yield {**exercise, 'id': f'math-{code}-{variant + 1}'}, answer


def drills():
    yield from islice(variants(), 985)
