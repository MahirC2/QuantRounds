"""Build the Trading bank's market, risk and derivatives scenarios.

Each exercise has a permanent key. The order of a group's variants is fixed so
rebuilding the deck preserves bookmarks, prior grades and printed numbers.
"""
from math import ceil, sqrt
from statistics import mean, pvariance
from decimal import Decimal, ROUND_HALF_UP


def show(value):
    return f"{value:.8f}".rstrip("0").rstrip(".") if isinstance(value, float) else str(value)


def price(cents):
    return f"${cents / 100:.2f}"


def series(values):
    return ", ".join(map(show, values))


def case(i):
    """Create one independent set of markets. Vary levels, sizes and event order."""
    questions = []

    def ask(key, title, difficulty, unit, question, hint, working, answer):
        exact = Decimal(str(round(answer, 10)))
        rounded = exact.quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
        if exact != rounded:
            question += " Round the final answer to four decimal places."
        result = show(float(rounded))
        suffix = f"{result} {unit}"
        if unit in ("%", "¢", "×", "σ"):
            suffix = f"{result}{unit}"
        elif unit == "$":
            suffix = f"${result}" if rounded >= 0 else f"−${result[1:]}"
        questions.append((dict(
            id=f"desk-{key}-{i + 1}", title=f"{title} · {context}", topic=topic,
            difficulty=difficulty, unit=unit, question=question, hint=hint,
            explanation=f"{working} This gives {suffix}.",
        ), float(rounded)))

    topic = "Market microstructure"
    mid = [2050, 6120, 2560, 4780, 5040, 9380, 1290, 14000][i]
    half = [2, 3, 4, 8, 1, 5, 6, 10][i]
    bid, ask_price = mid - half, mid + half
    bsize = 20 * [7, 3, 4, 9, 2, 5, 8, 1][i]
    asize = 200 - bsize
    context = f"{price(bid)} bid"
    quote = f"The best bid is {price(bid)} for {bsize} shares and the best ask is {price(ask_price)} for {asize} shares."
    ask("depth-skew", "Signed depth imbalance", "Easy", "%",
        f"{quote} What is bid size minus ask size as a percentage of total displayed size?",
        "The sign is positive when buyers show more size.",
        f"The signed difference is {bsize - asize} shares. Divide by {asize + bsize} and multiply by 100.", (bsize - asize) / 2)
    ask("microprice-premium", "Microprice premium to mid", "Medium", "¢",
        f"{quote} The microprice weights the ask price by bid size and the bid price by ask size. How many cents above the midpoint is it? Use a negative answer if below.",
        "Use the weighted average of the two price deviations from the midpoint.",
        f"The offsets are +{half}¢ and −{half}¢. Their weighted mean is {half} × ({bsize} − {asize}) / 200.", half * (bsize - asize) / 200)
    ask("compress-spread", "Tighten both quotes", "Easy", "ticks",
        f"{quote} A tick is half a cent. Both sides improve by one tick each. How many ticks wide is the new spread?",
        "Each side moves toward the other by half a cent.",
        f"The original spread is {2 * half}¢, or {4 * half} ticks. Two one-tick improvements compress it by two ticks.", 4 * half - 2)
    new_mid = mid + [3, -2, 6, -5, 4, -8, 7, -3][i]
    ask("realized-spread", "Realized spread on a buy", "Medium", "¢",
        f"A buyer lifts the ask at {price(ask_price)}. Five seconds later the midpoint is {price(new_mid)}. What is the signed realized spread in cents, defined as twice the buy price less twice the later midpoint?",
        "Convert both prices to cents before subtracting.",
        f"The difference in cents is {ask_price} − {new_mid} = {ask_price - new_mid}. Double this difference.", 2 * (ask_price - new_mid))
    ask("cancel-depth", "Rebalance displayed liquidity", "Medium", "shares",
        f"{quote} The larger queue is reduced by cancellations until the two queues have equal size. How many shares cancel?",
        "Hold the smaller queue fixed.",
        f"The target is {min(bsize, asize)} shares on each side. Subtract that from the larger size of {max(bsize, asize)}.", abs(bsize - asize))
    target = [55, 40, 65, 80, 75, 60, 85, 35][i]
    ask("bid-weight", "Reach a target bid weight", "Hard", "shares",
        f"{quote} Only new bid orders may arrive. How many whole shares must join the bid at minimum to make bid depth at least {target}% of total depth?",
        "Adding a share changes the numerator and the denominator.",
        f"Require 100 × ({bsize} + x) ≥ {target} × (200 + x). Round the lower bound on x up to a whole share and clip it at zero.",
        max(0, ceil((target * 200 - 100 * bsize) / (100 - target))))

    topic = "Order execution"
    n1, n2, n3 = 10 * (3 + i), 20 * (8 - i), 5 * (4 + i)
    p1, p2, p3 = ask_price, ask_price + 2 + i, ask_price + 5 + 2 * i
    quantity = n1 + n2 + n3
    book = f"An ask book shows {n1} shares at {price(p1)}, {n2} at {price(p2)} and {2*n3} at {price(p3)}. A market buy of {quantity} shares walks this book in price order."
    cost = n1 * p1 + n2 * p2 + n3 * p3
    premium = cost - quantity * p1
    context = f"{quantity}-share sweep"
    ask("sweep-vwap", "Volume-weighted fill price", "Medium", "¢",
        f"{book} What is the average execution price in cents?",
        "Use only executed size at the final level.",
        f"Take {n1}, {n2} and {n3} shares respectively. Total cost is {cost} cents. Divide by {quantity}.", cost / quantity)
    ask("walk-cost", "Cost of walking the book", "Medium", "¢",
        f"{book} How many cents more does the buyer pay in total than if the best ask could fill the whole order?",
        "Shares at the best ask add zero to the difference.",
        f"Pay {p2-p1}¢ extra on {n2} shares and {p3-p1}¢ extra on {n3} shares. Sum both contributions.", premium)
    ask("top-level-share", "Fraction filled at touch", "Easy", "%",
        f"{book} What percentage of the buy executes at the original best ask?",
        "The initial ask queue is exhausted before the next price trades.",
        f"The first level supplies {n1} out of {quantity} shares. Multiply that fraction by 100.", 100 * n1 / quantity)
    ask("ioc-limit", "Unfilled limit quantity", "Easy", "shares",
        f"{book} If the buyer instead used an immediate-or-cancel limit at {price(p2)}, how many shares would be cancelled?",
        "Only levels at or below the limit can fill.",
        f"At most {n1} + {n2} shares trade. Subtract this from the requested {quantity}.", n3)
    fee = 1 + i % 3
    ask("sweep-shortfall", "Implementation shortfall with fees", "Hard", "$",
        f"{book} Relative to the decision price of {price(mid)}, what is the total dollar shortfall including a {fee}¢ per-share fee?",
        "Subtract the decision notional from the execution notional plus fees.",
        f"The three fills cost {cost}¢. Add {quantity * fee}¢ of fees, subtract {quantity * mid}¢ at the decision price and divide by 100.", (cost + quantity * (fee - mid)) / 100)
    ask("sweep-residual", "Value of remaining asks", "Medium", "$",
        f"{book} What is the remaining dollar notional across these three ask levels after execution?",
        "The first two levels clear completely.",
        f"The buyer takes {n3} of the {2*n3} shares at the final level. Multiply the remaining {n3} shares by {price(p3)}.", n3 * p3 / 100)

    topic = "Queue priority"
    ahead = 100 + 13 * i
    ours = 44 + 7 * i
    behind = 55 + 5 * i
    cancelled = 11 + 3 * i
    sell = ahead - cancelled + 16 + 4 * i
    context = f"{ours} shares resting"
    queue = f"A FIFO bid queue has {ahead} shares ahead of your {ours} shares and {behind} behind. First {cancelled} shares ahead cancel. A sell then executes {sell} shares against this level."
    filled = sell - (ahead - cancelled)
    ask("fifo-outstanding", "Remaining order size", "Medium", "shares",
        f"{queue} How many shares of your bid remain?",
        "Deduct cancellations from the queue ahead before processing the sell.",
        f"The first {ahead - cancelled} shares trade ahead of you. Your bid fills {filled} shares out of {ours}.", ours - filled)
    ask("lost-priority", "Cost of losing priority", "Hard", "shares",
        f"{queue} Suppose you had moved to the back of the queue immediately before the sell. How many fewer shares would you have filled?",
        "Compare your fills with and without the additional queue ahead.",
        f"You actually fill {filled}. At the back, {ahead-cancelled+behind} shares would be ahead and the sell would not reach you.", filled)
    ask("fifo-threshold", "Size needed to finish", "Easy", "shares",
        f"A FIFO bid of {ours} shares has {ahead} ahead. After {cancelled} shares ahead cancel, what total aggressive sell size at this price would completely fill your bid?",
        "Both the remaining orders ahead and your entire bid must trade.",
        f"The sell must cover {ahead} − {cancelled} shares, then your {ours}.", ahead - cancelled + ours)
    ask("pro-rata", "First-pass pro rata allocation", "Medium", "shares",
        f"A price level contains orders for {ahead}, {ours} and {behind} shares. Allocate a {sell}-share execution in proportion to displayed sizes, rounding each allocation down. How many shares go to the {ours}-share order before leftovers are assigned?",
        "Divide by the sum of all three sizes. Round only the final allocation down.",
        f"The raw allocation is {sell} × {ours} / {ahead + ours + behind}. Take its integer floor.", sell * ours // (ahead + ours + behind))
    ask("pro-rata-residue", "Shares left for the tie-break", "Hard", "shares",
        f"Three bids of {ahead}, {ours} and {behind} shares split a {sell}-share sell pro rata. Each allocation is first rounded down. How many shares remain to assign after this pass?",
        "Round the three allocations separately.",
        f"The first-pass allocations are {series([sell * x // (ahead + ours + behind) for x in (ahead, ours, behind)])}. Subtract their sum from {sell}.",
        sell - sum(sell * x // (ahead + ours + behind) for x in (ahead, ours, behind)))
    peak = [7, 12, 8, 6, 5, 22, 15, 11][i]
    ask("iceberg-refresh", "Iceberg replenishments", "Medium", "refreshes",
        f"A hidden-reserve order totals {ours} shares and displays at most {peak} at a time. It replenishes only when the displayed slice is consumed and reserve remains. How many replenishments occur before it fully trades?",
        "The first displayed slice is present from the start.",
        f"The order needs ceiling({ours}/{peak}) slices. Subtract the initial display.", ceil(ours / peak) - 1)

    topic = "Market making"
    win = 6 + i
    loss = 12 + 3 * i
    toxic = [35, 10, 45, 20, 25, 40, 30, 15][i]
    rebate = [0.1, 0.3, 0.4, 0.6, 0.2, 0.5, 0.8, 0.7][i]
    context = f"{toxic}% informed flow"
    maker = f"A passive fill gains {win}¢ on ordinary flow and loses {loss}¢ on informed flow before rebates. Informed flow accounts for {toxic}% of fills. Every fill earns a {rebate}¢ rebate."
    ev = win - (win + loss) * toxic / 100
    ask("maker-ev", "Expected edge per fill", "Medium", "¢",
        f"{maker} What is the expected net edge per fill in cents?",
        "The rebate applies in both states.",
        f"Weight +{win}¢ by {100-toxic}% and −{loss}¢ by {toxic}%. This gives {show(ev)}¢ before the {rebate}¢ rebate.", ev + rebate)
    ask("maker-stdev", "Dispersion of fill returns", "Hard", "¢",
        f"{maker} Find the population standard deviation of a single fill’s net return.",
        "A constant rebate cannot affect dispersion. For two states the standard deviation is their payoff gap times √(p(1−p)).",
        f"The gap is {win + loss}¢. Multiply it by the square root of {toxic/100} × {(100-toxic)/100}.", (win + loss) * sqrt(toxic*(100-toxic)) / 100)
    ask("maker-rebate", "Required maker rebate", "Medium", "¢",
        f"{maker} What total rebate per fill would be required to earn an expected {win}¢ net per fill? Give the replacement rebate, including any existing rebate.",
        "Solve for a new rebate added to the pre-rebate expectation.",
        f"Before rebates, the edge is {show(ev)}¢. The target minus that value gives the replacement rebate.", win - ev)
    hit = 18 + i * 7
    ask("posted-edge", "Value per posted quote", "Hard", "¢",
        f"{maker} A posted quote fills with probability {hit}% and costs 0.2¢ to submit regardless of execution. Find its expected net profit.",
        "Condition on a fill first. The submission cost applies even when the quote misses.",
        f"Net edge per fill is {show(ev + rebate)}¢. Multiply by {hit/100} then subtract 0.2¢.", (ev + rebate)*hit/100 - 0.2)
    ask("maker-total", "Expected daily maker P&L", "Medium", "$",
        f"{maker} For {quantity * 10} fills under these conditions, what is the expected total dollar profit?",
        "Use linearity of expectation and convert cents to dollars.",
        f"The expected profit per fill is {show(ev + rebate)}¢. Multiply by {quantity * 10} and divide by 100.", (ev + rebate)*quantity/10)
    ask("adverse-cost", "Value of a flow screen", "Medium", "¢",
        f"{maker} A screen halves the informed percentage among fills, with ordinary fills making up the rest. By how many cents does the expected edge per fill increase?",
        "Each shift from informed to ordinary earns the full gap between the two payoffs.",
        f"The mix shifts by {toxic / 2} percentage points across a {win + loss}¢ gap. The rebate cancels in the comparison.", (win + loss)*toxic/200)


    def solve(key, name, level, unit, query, hint, calculation, value):
        ask(key, name, level, unit, f"{setup} {query}", hint, calculation, value)

    topic = "Portfolio risk"
    a, b = 8 + i, 22 - i
    w = [10, 25, 40, 55, 70, 20, 60, 85][i]
    rho = [-0.4, 0.2, 0.7, -0.5, 0.4, 0.1, 0.6, -0.6][i]
    context = f"{w}/{100-w} allocation"
    u, v = w / 100, (100 - w)/100
    cov = a * b * rho
    var = (u*a)**2 + (v*b)**2 + 2*u*v*cov
    setup = f"A portfolio holds {w}% in A and the rest in B. Their annual volatilities are {a}% and {b}%, with correlation {rho}."
    solve("basket-sigma", "Annual basket volatility", "Medium", "%",
          "What is the portfolio’s annual volatility?",
          "Compute portfolio variance before taking a square root.",
          f"In squared percentage points the variance is ({u} × {a})² + ({v} × {b})² + 2 × {u} × {v} × {show(cov)} = {show(var)}. Take the square root.", sqrt(var))
    solve("basket-beta", "Beta to the second asset", "Hard", "beta",
          "What is the portfolio beta with respect to B?",
          "Divide portfolio covariance with B by B’s variance.",
          f"The covariance is {u} × {show(cov)} + {v} × {b*b}. Divide by {b*b}.", (u*cov + v*b*b)/(b*b))
    solve("risk-budget", "Share of variance from A", "Hard", "%",
          "What percentage of total variance is attributed to A if the covariance term is split equally? Keep the sign.",
          "Include A’s standalone variance contribution and half the cross term.",
          f"A contributes ({u} × {a})² + {u} × {v} × {show(cov)}. Divide by portfolio variance {show(var)} and multiply by 100.", 100*((u*a)**2+u*v*cov)/var)
    solve("basket-target", "Scale to a volatility target", "Hard", "×",
          "What positive multiple of this allocation gives 10% volatility if the balance is held or borrowed at a risk-free rate?",
          "Volatility scales linearly with a positive exposure multiplier.",
          f"Use variance {show(var)} in squared percentage points. Divide 10 by its square root.", 10/sqrt(var))
    solve("basket-uncorrelated", "A zero-correlation stress", "Medium", "%",
          "What would the annual volatility be if correlation fell or rose to zero, holding weights and individual volatilities fixed?",
          "Set the cross term to zero.",
          f"Take the square root of ({u} × {a})² + ({v} × {b})².", sqrt((u*a)**2 + (v*b)**2))
    solve("minimum-risk", "Minimum-variance reallocation", "Hard", "%",
          "If short selling is allowed and weights sum to one, what weight in A minimizes portfolio variance?",
          "Differentiate the variance after writing the weight of B as one minus the weight of A.",
          f"Divide B’s variance less covariance, {show(b*b-cov)}, by the variance of A minus B, {show(a*a+b*b-2*cov)}. Convert to percent.", 100*(b*b-cov)/(a*a+b*b-2*cov))

    topic = "Inventory risk"
    capital = (50 + i * 15) * 1000
    long = 1200 + i * 200
    short = 500 + i * 150
    spot = 32 + i * 3
    hedge = 22 + 2*i
    context = f"${capital:,} equity"
    setup = f"A desk has ${capital:,} equity, is long {long:,} shares of A at ${spot} and short {short:,} shares of B at ${hedge}. Ignore fees and financing."
    x, y = long * spot, short * hedge
    solve("gross-ratio", "Gross leverage", "Easy", "×", "What is gross exposure divided by equity?",
          "Use the absolute notional of each position.", f"Add ${x:,} and ${y:,}, then divide by ${capital:,}.", (x+y)/capital)
    solve("net-ratio", "Net exposure ratio", "Easy", "%", "What is signed net exposure as a percentage of equity?",
          "Treat the short as negative.", f"Divide ${x-y:,} of net exposure by ${capital:,} and convert to percent.", 100*(x-y)/capital)
    solve("equity-stress", "Opposing price shocks", "Medium", "$", "What equity remains after A falls 8% and B rises 5%?",
          "Both moves lose money for the desk.", f"Subtract 8% of ${x:,} and 5% of ${y:,} from starting equity.", capital - x*.08 - y*.05)
    solve("gross-headroom", "Headroom for a new long", "Medium", "shares", "What is the maximum number of additional whole shares of A allowed under a gross exposure limit of twice equity?",
          "Use the unused gross limit at current prices.", f"Remaining exposure is ${2*capital-x-y:,}. Divide by {spot} and round down.", (2*capital-x-y)//spot)
    solve("neutral-pair", "Reach dollar neutrality", "Medium", "shares", "How many additional whole shares of B must be shorted at minimum to make net exposure nonpositive?",
          "Reduce signed exposure by one B share price per additional short.",
          f"Divide net exposure ${x-y:,} by ${hedge} and round up.", ceil((x-y)/hedge))
    solve("pair-flat", "Break-even hedge return", "Hard", "%", "If A loses 3%, what signed return on B exactly offsets the loss?",
          "The change in net value is long notional times A’s return minus short notional times B’s return.",
          f"The long loses ${show(x*.03)}. Divide its negative P&L by ${y:,} and convert to percent.", -3*x/y)

    topic = "Derivatives"
    strike = 50 + i*10
    step = [5, 12, 7, 6, 15, 9, 8, 11][i]
    premium = [2, 5, 3, 4, 6, 2, 5, 7][i]
    end = strike + [3, 7, 4, 11, 12, 6, 5, 9][i]
    upper = strike + step
    context = f"${strike} lower strike"
    setup = f"You buy a call struck at ${strike} and sell a call struck at ${upper} on the same stock and expiry. Net premium paid is ${premium} per share. Ignore interest and fees."
    cap = step - premium
    solve("call-cap", "Maximum spread profit", "Easy", "$", "What is the maximum possible profit per share?",
          "Above the higher strike both calls have the same slope.", f"The payoff caps at ${step}. Subtract the ${premium} debit.", cap)
    solve("call-expiry", "Spread at settlement", "Medium", "$", f"At an expiry price of ${end}, what is signed profit per share?",
          "Value each call separately before deducting premium.",
          f"The long pays ${end-strike} and the short costs ${max(0,end-upper)}. Subtract the debit as well.", min(step, end-strike)-premium)
    solve("call-cost", "Gross payout target", "Medium", "$", f"What is the lowest stock settlement price giving a gross payoff of ${show(step*.75)} per share?",
          "Invert the rising part of the spread payoff.", f"Gross payoff increases dollar for dollar from the ${strike} strike. Add the target payoff to that strike.", strike+step*.75)
    solve("call-return", "Return on debit", "Medium", "%", "What is maximum net profit as a percentage of premium paid?",
          "Compute the capped gross payoff and then deduct premium.",
          f"Net profit caps at ${cap}. Divide by the debit of ${premium} and convert to percent.", 100*cap/premium)
    solve("call-sizing", "Contracts within a loss budget", "Medium", "spreads", f"One spread covers 100 shares. With a loss budget of ${capital//4:,}, how many whole spreads can you buy?",
          "The worst case is a worthless spread at expiry.", f"The maximum loss on one spread is ${premium*100}. Divide the loss budget by this amount and round down.", capital//4//(premium*100))
    solve("binary-call", "Binary settlement odds", "Hard", "%", "Suppose the only possible settlement prices are below both strikes or above both strikes. Under zero rates, what risk-neutral probability of the high outcome is implied by the debit?",
          "The low outcome pays zero. Solve for the weight on the high outcome.",
          f"The high outcome pays ${step}. Equate its weighted payoff to the price of ${premium} and convert the weight to percent.", 100*premium/step)

    topic = "Option Greeks"
    contracts = [12, 7, 24, 25, 9, 15, 40, 32][i]
    delta = [.55, .42, .30, .65, .18, .72, .25, .5][i]
    gamma = [.03, .04, .02, .05, .06, .01, .08, .07][i]
    move = [2, -1, 3, -2, 1, -3, 1.5, -1.5][i]
    units = 100 * contracts
    context = f"{contracts} calls"
    setup = f"You hold {contracts} long calls on 100 shares each. Per share, delta is {delta} and gamma is {gamma} per dollar. Use constant gamma and ignore time and volatility changes."
    linear = units * delta * move
    convex = 0.5 * units * gamma * move**2
    solve("call-start", "Size the initial delta hedge", "Easy", "shares", "How many shares should you short for initial delta neutrality?",
          "Convert per-share delta to total share-equivalents.", f"Multiply {units} by {delta}.", units*delta)
    solve("gamma-pl", "Delta-hedged move", "Medium", "$", f"The stock changes by ${move:+g} after you hedge the initial delta with stock. Approximate the combined P&L using delta and gamma.",
          "The hedge removes the first-order change.", f"Use half the gamma exposure times the squared move, 0.5 × {units} × {gamma} × ({move})².", convex)
    solve("delta-rebalance", "Rebalance after a jump", "Medium", "shares", f"The stock changes by ${move:+g} after the initial stock hedge. How many additional shares should you trade to restore neutrality? Use a positive sign for purchases.",
          "Hedge the change in portfolio delta with the opposite stock trade.", f"Delta changes by {units} × {gamma} × ({move}) shares. Reverse that sign.", -units*gamma*move)
    solve("full-option-pl", "Unhedged option P&L", "Medium", "$", f"The stock changes by ${move:+g}. With no hedge, what is the approximate total dollar P&L through second order?",
          "Include both the signed linear term and positive curvature.",
          f"The delta term is ${show(linear)}. The gamma term is ${show(convex)}. Add them.", linear+convex)
    solve("half-delta-hedge", "Partial hedge exposure", "Hard", "shares", f"You short stock to hedge half the initial delta. The stock then changes by ${move:+g}. What is the signed net share-equivalent exposure after the move and before rebalancing?",
          "Add the change in delta to half the starting exposure.",
          f"The residual initial exposure is {show(units*delta/2)}. Add {units} × {gamma} × ({move}).", units*(delta/2+gamma*move))
    solve("gamma-flat", "Gamma-neutral overlay", "Hard", "contracts", "An alternative call has gamma 0.02 per dollar per share and a 100-share multiplier. How many alternative contracts should you sell to make the portfolio gamma-neutral? Allow fractional contracts.",
          "Divide the current total gamma by the gamma per alternative contract.",
          f"Each alternative contract offsets 2 units of gamma. The long position has {show(units*gamma)} units.", units*gamma/2)

    topic = "Futures"
    futures = 2500 + 75*i
    factor = [25, 10, 50, 5, 20, 100, 40, 15][i]
    count = 5+i
    change = [8, -14, 23, -17, 6, -11, 19, -21][i]
    context = f"{futures} entry"
    setup = f"A trader shorts {count} index futures at {futures} points. Each point is worth ${factor} per contract. Each contract requires ${factor*100:,} initial margin and ${factor*80:,} maintenance margin. Start with exactly the initial margin."
    pl = -count * factor * change
    solve("futures-notional", "Absolute futures notional", "Easy", "$", "What is the total absolute entry notional?",
          "Multiply the index level by the dollar multiplier and number of contracts.",
          f"Gross notional is {futures} × {factor} × {count}.", futures*factor*count)
    solve("futures-variation", "Variation margin transfer", "Easy", "$", f"The index future settles at {futures+change}. What is the signed variation margin payment to the trader?",
          "A short receives cash when the settlement price falls.",
          f"Subtract settlement from entry, then multiply by {factor} × {count}.", pl)
    solve("futures-equity", "Balance before a margin call", "Medium", "$", f"Settlement is {futures+change}. What is the account balance before any additional deposits?",
          "Add variation margin to the starting deposit.",
          f"Starting margin is ${factor*count*100:,}. Add the signed variation of ${pl:,}.", factor*count*100 + pl)
    solve("margin-call", "Restore initial margin", "Medium", "$", f"The futures price rises by {25+i} points. If a drop below maintenance requires restoration to initial margin, what deposit is required?",
          "Check the maintenance trigger, then cover the full loss.",
          f"The buffer is 20 points per contract. The rise exceeds that, so replace the loss of {25+i} × {count} × {factor} dollars.", (25+i)*count*factor)
    solve("margin-gap", "First settlement below maintenance", "Medium", "points", "With a tick size of 0.25 index points, what is the lowest settlement price that puts the account strictly below maintenance?",
          "Compute the loss buffer per contract in points, then move one more tick.",
          f"The buffer is ${20*factor} / {factor} = 20 points. Add 20.25 to the entry price.", futures+20.25)
    solve("margin-stress", "Collateral after a margin increase", "Hard", "$", f"Initial margin rises by 15% and settlement rises {i+2} points. The broker requires the new initial margin in full. How much cash must the trader add?",
          "Fund both the higher deposit and the loss on the short.",
          f"The new requirement adds ${15*count*factor:,}. Settlement costs another ${(i+2)*count*factor:,}.", (17+i)*count*factor)


    topic = "Fixed income"
    years = [1, 3, 4, 5, 7, 10, 15, 20][i]
    rate = [2, 3, 4, 5, 6, 2.5, 3.5, 4.5][i]
    face = (i + 1) * 10000
    df = (1 + rate/100)**(-years)
    context = f"{years}y zero"
    setup = f"A default-free zero-coupon bond pays ${face:,} in {years} {'year' if years == 1 else 'years'}. Its annual effective yield is {rate}%."
    solve("zero-pv", "Discount the redemption", "Easy", "$", "What is its present value?",
          "Discount the only cash flow using annual compounding.",
          f"Divide {face} by (1 + {rate/100}) raised to the power {years}.", face*df)
    solve("zero-carry", "One year of roll-down", "Medium", "$", "If its yield stays constant, what is the dollar gain from holding the bond for a year, including redemption if it matures?",
          "A zero appreciates at its yield when the yield stays constant.",
          f"The current price is {face} / (1 + {rate/100})^{years}. Multiply this by {rate/100}.", face*df*rate/100)
    solve("modified-duration", "Modified duration", "Medium", "years", "What is its modified duration?",
          "A zero has Macaulay duration equal to its remaining term.",
          f"Divide {years} by one plus the yield, {show(1+rate/100)}.", years/(1+rate/100))
    solve("zero-dv01", "First-order DV01", "Hard", "$", "What is the magnitude of the approximate dollar price change for a one-basis-point yield increase, using modified duration?",
          "Multiply price by modified duration and 0.0001.",
          f"Use {face} × {years} × 0.0001 / (1 + {rate/100})^{years+1}.", face*df*years/(1+rate/100)*.0001)
    solve("zero-bump", "Exact yield shock", "Medium", "%", "What is the signed percentage change in price for an immediate 50-basis-point yield increase? Reprice exactly.",
          "Divide the bumped discount factor by the original discount factor.",
          f"Compute 100 × [((1 + {rate/100}) / (1 + {show(rate/100+.005)}))^{years} − 1].", 100*(((1+rate/100)/(1+rate/100+.005))**years-1))
    solve("zero-convexity", "Annual yield convexity", "Hard", "years²", "Find the second derivative of price with respect to yield, divided by price. Express yield as a decimal when differentiating.",
          "Differentiate the discount factor twice.",
          f"The normalized second derivative is {years} × {years+1} / (1 + {rate/100})².", years*(years+1)/(1+rate/100)**2)

    topic = "FX and carry"
    eur = [108, 117, 101, 120, 109, 112, 105, 115][i] / 100
    yen = [150, 146, 155, 120, 134, 160, 128, 142][i]
    usd_rate, eur_rate = 1 + (i*3) % 8, 2 + (i*2) % 5
    if eur_rate == usd_rate:
        eur_rate += 1
    context = f"EUR/USD {eur:.2f}"
    setup = f"Spot quotes are {eur:.2f} USD per EUR and {yen} JPY per USD. One-year effective rates are {usd_rate}% in USD and {eur_rate}% in EUR. Ignore transaction costs."
    fwd = eur*(1+usd_rate/100)/(1+eur_rate/100)
    solve("fx-cross", "Build a yen cross", "Easy", "JPY", "How many yen buy one euro at spot?",
          "Convert one euro to dollars, then dollars to yen.",
          f"Multiply {eur} USD per EUR by {yen} JPY per USD.", eur*yen)
    solve("reverse-cross", "Reverse conversion", "Easy", "EUR", "How many euros can you buy with 1,000,000 yen at spot?",
          "Divide the yen balance by the yen price of a euro.",
          f"Divide 1,000,000 by {yen}, then by {eur}.", 1e6/(eur*yen))
    solve("covered-parity", "One-year covered forward", "Medium", "USD", "How many USD per EUR is the no-arbitrage one-year forward rate?",
          "Scale the spot rate by USD growth divided by EUR growth.",
          f"Compute {eur} × {show(1+usd_rate/100)} / {show(1+eur_rate/100)}.", fwd)
    solve("fx-points", "Forward points in pips", "Medium", "pips", "At covered interest parity, how many signed pips above spot is the one-year USD-per-EUR forward? One pip is 0.0001 USD per EUR.",
          "Convert forward minus spot to pips.",
          f"Calculate 10,000 × {eur} × (({100+usd_rate}/{100+eur_rate}) − 1).", (fwd-eur)*10000)
    solve("fx-funding", "Fund a euro liability", "Medium", "USD", "How many dollars must you convert today and invest in euros to pay €100,000 in one year?",
          "Discount the liability using the euro rate before using spot.",
          f"Convert the discounted liability at spot, 100,000 × {eur} / {show(1+eur_rate/100)}.", 1e5*eur/(1+eur_rate/100))
    solve("fx-forward-pl", "Forward hedge settlement", "Hard", "USD", f"You sell €50,000 one year forward at covered parity. At delivery the spot rate is {eur+.02:.2f} USD per EUR. What is the signed USD value at delivery of the short forward?",
          "A short forward benefits if the contracted rate exceeds the delivery spot rate.",
          f"Multiply 50,000 by the difference between {eur} × {100+usd_rate}/{100+eur_rate} and {eur+.02:.2f}.", 5e4*(fwd-eur-.02))

    topic = "Relative value"
    nav = 46 + i*9
    etf = nav*100 + [15, 21, 26, 17, 34, 41, 12, 38][i]
    block = 500 * (i+2)
    fee = [35, 90, 75, 130, 93, 49, 160, 118][i]
    gap = etf - nav*100
    context = f"${nav} basket"
    setup = f"An ETF trades at {price(etf)}. Its components cost exactly ${nav} per ETF share. A creation block has {block:,} shares and a fixed fee of ${fee}. Assume immediate creation, prices executable at any size, and no other costs."
    edge = gap*block/100 - fee
    solve("nav-premium", "ETF premium in basis points", "Easy", "bps", "What is the quoted premium over basket value, measured in basis points of basket value before costs?",
          "Use the basket as denominator.", f"The gap is {gap} cents. Divide by {nav*100} cents and multiply by 10,000.", gap*100/nav)
    solve("creation-profit", "Create and sell one block", "Medium", "$", "What dollar profit can be locked in by buying components, creating one block and selling it?",
          "Deduct the creation fee once per block.",
          f"Gross profit is {gap}¢ × {block} shares. Convert to dollars and deduct ${fee}.", edge)
    solve("creation-hurdle", "Break-even ETF quote", "Medium", "$", "If the ETF quote changes and can be fractional, what sale price per ETF share would exactly cover all creation costs?",
          "Allocate the fixed fee across the creation block.",
          f"Add {fee}/{block} dollars per share to the ${nav} component cost.", nav+fee/block)
    solve("etf-tick", "First profitable cent tick", "Hard", "¢", "With a one-cent ETF tick, what is the smallest premium in whole cents per share that generates a strictly positive net block profit?",
          "An exact break-even tick does not qualify.",
          f"Take the floor of {fee*100}/{block} cents and add one.", (fee*100)//block + 1)
    solve("etf-capacity", "Prefund the creation", "Medium", "blocks", "How many whole blocks can you create with a $1,000,000 cash budget if both components and fees must be paid before any sale proceeds arrive?",
          "Include one fee in the cash requirement for each block.",
          f"Each block costs ${nav*block+fee:,} up front. Divide the budget by this figure and round down.", 1_000_000//(nav*block + fee))
    solve("etf-slippage", "Allowable component slippage", "Medium", "¢", "If the ETF sale price stays fixed, how many additional cents per share can be paid for components before net creation profit falls to zero?",
          "Express the current net profit per share in cents.",
          f"The {gap}¢ premium must cover the fee of {fee*100}/{block} cents per share. The remainder is the slippage budget.", gap-fee*100/block)

    topic = "Execution benchmarks"
    tape = [80 + 5*i, 150 - 4*i, 40 + 6*i, 90 + 10*i]
    prints = [mid+3, mid-5+i, mid+2*i, mid-8+i]
    volume = sum(tape)
    total = sum(p*q for p, q in zip(prints, tape))
    vwap = total/volume
    twap = mean(prints)
    context = f"{volume} shares traded"
    setup = f"Four equal-length intervals have prices in cents of [{series(prints)}] and corresponding traded share counts [{series(tape)}]. Treat each interval’s price as constant."
    solve("tape-twap", "Time-weighted tape price", "Easy", "¢", "What is the time-weighted average price?",
          "All four observations have equal duration.", f"Divide the sum of prices, {sum(prints)} cents, by 4.", twap)
    solve("tape-twap-vwap", "VWAP relative to TWAP", "Medium", "¢", "By how many cents does the volume-weighted average exceed the time-weighted average? Give a signed answer.",
          "Use price times size for VWAP and equal weights for TWAP.",
          f"VWAP is {total}/{volume} cents. Subtract the arithmetic mean of {show(twap)} cents.", vwap-twap)
    solve("tape-participation", "Discrete participation cap", "Medium", "shares", "A strategy may buy at most 12% of each interval’s recorded volume, in whole shares, with no carryover. What is the maximum total purchase?",
          "Apply the floor separately for each interval.",
          f"The interval allowances are {series([12*q//100 for q in tape])}. Add them.", sum(12*q//100 for q in tape))
    solve("tape-exclusion", "Exclude the closing print", "Medium", "¢", "Recalculate VWAP using only the first three intervals.",
          "Remove both notional and volume from the final interval.",
          f"The retained notional is {total-tape[-1]*prints[-1]} cents over {volume-tape[-1]} shares.", (total-tape[-1]*prints[-1])/(volume-tape[-1]))
    solve("tape-median", "Median executed share", "Medium", "¢", "What is the lowest price such that at least half the traded shares executed at or below that price?",
          "Sort by price, then accumulate volumes until at least half the shares are covered.",
          f"Sorted price and size pairs are {', '.join(f'{p}¢ × {q}' for p,q in sorted(zip(prints,tape)))}. Locate share number {ceil(volume/2)}.",
          sorted(p for p,q in zip(prints,tape) for _ in range(q))[(volume-1)//2])
    solve("tape-correction", "Late volume correction", "Hard", "¢", "A correction replaces the second price with a price 5¢ higher and halves its volume. What is the corrected VWAP?",
          "Replace the second interval’s entire notional contribution and update the denominator.",
          f"Corrected notional is {total} − {tape[1]} × {prints[1]} + {tape[1]//2} × {prints[1]+5} cents. Divide by {volume-tape[1]//2}.",
          (total - tape[1]//2*(prints[1]-5))/(volume-tape[1]//2))

    topic = "Statistical arbitrage"
    coeff = [1.4, 1.2, .6, .75, 1.5, .8, 1.1, 2.0][i]
    center = 3+i
    sigma = [2, 3, 4, 5, 1.5, 2.5, 3.5, 4.5][i]
    z = [-2, 1.5, 2, -1.5, 3, -2.5, 1, -1][i]
    persistence = [0.75, .6, .5, .8, .4, .9, .7, .25][i]
    spread = center + z*sigma
    stock_b = 40 + 4*i
    stock_a = coeff*stock_b + spread
    context = f"hedge ratio {coeff}"
    setup = f"The spread is A − {coeff} × B in dollars. A trades at ${stock_a:.2f} and B at ${stock_b}. The historical spread mean is ${center} with standard deviation ${sigma}."
    solve("pair-z", "Standardized spread", "Easy", "σ", "What is the current signed z-score?",
          "Subtract the historical mean and divide by the spread standard deviation.",
          f"The spread is ${show(spread)}. Divide its deviation of ${show(z*sigma)} by {sigma}.", z)
    solve("pair-trade", "Mean-reversion profit", "Medium", "$", "You enter 100 units of the spread in the direction that profits if it returns to the historical mean. What is the gross dollar profit if that occurs?",
          "Use the absolute distance to the mean since you choose the trade direction.",
          f"The spread starts at ${show(spread)}. Multiply its absolute distance from ${center} by 100.", abs(z*sigma)*100)
    solve("pair-entry", "Upper entry boundary", "Medium", "$", "Holding B fixed, at what price of A would the spread reach a z-score of +2.5?",
          "Convert the z-score to a spread, then add the B component.",
          f"Compute {center} + 2.5 × {sigma} + {coeff} × {stock_b}.", center+2.5*sigma+coeff*stock_b)
    solve("pair-roll", "Two-step spread forecast", "Hard", "$", f"Each day the expected next deviation from the mean is {persistence} times the current deviation. What spread do you forecast two days from now?",
          "Apply persistence twice to the deviation, then add the mean.",
          f"Compute {center} + ({show(z*sigma)}) × {persistence}².", center+z*sigma*persistence**2)
    solve("pair-exit", "Reversion to the exit band", "Hard", "$", "You trade 200 units toward the historical mean and exit at an absolute z-score of 0.5 on the original side of the mean. Total round-trip costs are $25. What is your net profit?",
          "Earn the change in absolute z-score times the spread standard deviation, then pay costs.",
          f"Gross movement per unit is ({abs(z)} − 0.5) × {sigma} dollars. Multiply by 200 and deduct $25.", (abs(z)-.5)*sigma*200-25)
    solve("pair-break", "Spread after a joint shock", "Medium", "σ", "A rises by $2 and B falls by $1. What is the new signed spread z-score?",
          "A fall in the subtracted leg raises the spread.",
          f"The spread moves up by {show(2+coeff)} dollars from {show(spread)}. Subtract {center} and divide by {sigma}.", z+(2+coeff)/sigma)


    topic = "Volatility"
    vol = 14 + i*2
    realized = [18, 12, 22, 19, 28, 26, 21, 30][i]
    size = 40 + i*10
    context = f"{vol}% strike"
    setup = f"A long variance swap pays ${size} per variance point at maturity. Its strike is {vol}² variance points. Realized volatility is {realized}% annualized. Square volatility in percentage points when computing variance."
    difference = realized**2 - vol**2
    solve("swap-pl", "Variance swap payoff", "Medium", "$", "What is the signed maturity payoff?",
          "Subtract the squared strike volatility from squared realized volatility.",
          f"Variance changes by {realized}² − {vol}² = {difference} points. Multiply by {size}.", difference*size)
    solve("swap-slope", "Slope at realized volatility", "Hard", "$/pt", "What is the derivative of payoff with respect to realized volatility measured in percentage points, evaluated at the realized value?",
          "Differentiate the squared volatility term.",
          f"The slope is twice {realized} times ${size} per volatility point.", 2*realized*size)
    solve("swap-cap", "Loss floor on a long swap", "Medium", "$", "Before realization, what was the maximum possible dollar loss assuming nonnegative volatility? Enter a positive amount.",
          "Find the minimum of the squared realized volatility term.",
          f"At zero realized volatility the loss is {vol}² × {size} dollars.", vol**2*size)
    solve("swap-revision", "One-point upward revision", "Medium", "$", "How many dollars does the payoff increase if realized volatility is revised upward by one percentage point?",
          "Subtract the two squared values before applying the multiplier.",
          f"The change is (({realized} + 1)² − {realized}²) × {size}.", (2*realized+1)*size)
    solve("swap-budget", "Volatility required for a target", "Hard", "%", "In an alternative scenario, which annualized realized volatility would give a $10,000 profit?",
          "Solve for a nonnegative volatility after adding the required variance spread to the strike.",
          f"Take the square root of {vol}² + 10,000/{size}.", sqrt(vol**2 + 10000/size))
    solve("swap-split", "Infer the second half", "Hard", "%", f"The first half of the contract recorded {realized-4}% annualized volatility. The full-period variance is the simple average of the two half-period annualized variances. What was second-half annualized volatility?",
          "Average variances, then take a square root.",
          f"The second-half variance is 2 × {realized}² − {realized-4}². Its positive square root gives the volatility.", sqrt(2*realized**2-(realized-4)**2))

    topic = "Funding"
    collateral = 100000*(i+2)
    haircut = 2 + i
    rate = 3.5 + .25*i
    days = [21, 42, 63, 14, 28, 56, 35, 49][i]
    amount = collateral*(100-haircut)//100
    carry = amount * rate/100*days/360
    context = f"{days}-day repo"
    setup = f"A repo borrower pledges securities worth ${collateral:,}. The lender advances their value less a {haircut}% haircut at a simple annual rate of {rate}% for {days} days, using ACT/360."
    solve("repo-proceeds", "Opening cash proceeds", "Easy", "$", "What amount does the borrower receive at inception?",
          "The haircut is a percentage of collateral value.", f"Advance {100-haircut}% of ${collateral:,}.", amount)
    solve("repo-payoff", "Cash due at maturity", "Medium", "$", "What cash amount retires the loan at maturity, including interest?",
          "Apply interest to the advance.",
          f"Multiply ${amount:,} by 1 + ({rate}/100) × {days}/360.", amount + carry)
    solve("repo-shock", "Collateral top-up", "Medium", "$", "Immediately after inception collateral falls by 6%. How many dollars’ worth of additional securities must be posted to maintain the original advance and haircut?",
          "The required full collateral value is unchanged.",
          f"Replace the lost 6% of ${collateral:,} in securities.", collateral*.06)
    solve("repo-cash", "Pay down after a haircut change", "Medium", "$", "The haircut rises by two percentage points immediately. With collateral unchanged, how much cash must be repaid?",
          "Compare advances under the two haircuts.",
          f"Maximum cash falls from {100-haircut}% to {98-haircut}% of ${collateral:,}.", .02*collateral)
    solve("repo-equity-return", "Levered carry return", "Hard", "%", "The borrower purchased these securities with the advance and cash equity equal to the haircut. Over the repo term they earn 1% on the full security value, before financing. What is the net percentage return on initial cash equity for the term?",
          "Deduct borrowing interest from the asset gain before dividing by initial equity.",
          f"Net income is ${collateral//100:,} less {amount} × {rate/100:g} × {days}/360 dollars. Divide by ${collateral-amount:,} and multiply by 100.", (collateral*.01-carry)*100/(collateral-amount))
    solve("repo-net-carry", "Break-even annual yield", "Hard", "%", "What simple annual yield on the entire collateral, also on ACT/360, exactly offsets interest on the advance? Assume no change in collateral price.",
          "Equate interest earned on securities with interest paid on borrowing.",
          f"The common day-count factor cancels. Scale {rate}% by the advance fraction of {100-haircut}%.", rate*(100-haircut)/100)

    topic = "Trading costs"
    volume = (3 + i)*20000
    threshold = 12000 + i*2000
    pay = 20 + i*2
    discount = 4 + i
    context = f"{volume:,}-share month"
    setup = f"An exchange charges ${pay} per 10,000 shares for the first {threshold:,} shares each month and ${discount} per 10,000 shares above that level. Fees accrue proportionally per share. You trade {volume:,} shares this month."
    bill = (threshold*pay + (volume-threshold)*discount)/10000
    solve("fee-tiers", "Marginal tier bill", "Easy", "$", "What is the total fee?",
          "Charge each tier only on its own shares.",
          f"Compute ({threshold} × {pay} + {volume-threshold} × {discount}) / 10,000.", bill)
    solve("fee-blend", "Blended fee per share", "Medium", "¢", "What is your average fee per share, in cents?",
          "First compute the whole monthly bill.",
          f"Pay ${show(bill)} over {volume} shares. Convert dollars to cents before dividing.", bill*100/volume)
    solve("fee-retro", "Value of retroactive pricing", "Easy", "$", "What would you save if the lower rate applied retroactively to every share after crossing the threshold?",
          "Only the first tier is repriced.",
          f"You save ${pay-discount} per 10,000 on the initial {threshold} shares.", (pay-discount)*threshold/10000)
    solve("fee-cap", "Orders under a fee cap", "Hard", "lots", "How many additional whole lots of 500 shares can you trade without exceeding $400 in total monthly fees?",
          "The additional shares are all in the second tier.",
          f"Subtract ${show(bill)} from $400. Divide the remaining budget by {discount}/20 dollars per lot and round down.",
          (400*10000 - threshold*pay - (volume-threshold)*discount)//(500*discount))
    solve("fee-cross", "Flat-fee competitor", "Medium", "$", f"A competitor charges a flat ${discount+3} per 10,000 shares with no fixed fees. What is the signed saving from switching the whole month to the competitor?",
          "A positive saving means the competitor costs less.",
          f"The original fee is ${show(bill)}. Subtract the competitor’s fee of ${show(volume*(discount+3)/10000)}.", bill-volume*(discount+3)/10000)
    solve("fee-reset", "Cost of splitting months", "Hard", "$", "If 10% of the volume moves to the following month, which otherwise has no trades, how much extra do you pay in total?",
          "Check which tier applies to the shifted shares in each month.",
          f"All {volume//10} shifted shares move from the low to the high rate, an extra ${pay-discount} per 10,000 shares.", volume*(pay-discount)/100000)

    topic = "Auction mechanics"
    base = 90 + i * 7
    buys = [180+10*i, 95+5*i, 30+2*i]
    sells = [40+6*i, 120+6*i, 175+10*i]
    prices = [base-1, base, base+1]
    demand = [sum(buys[j:]) for j in range(3)]
    supply = [sum(sells[:j+1]) for j in range(3)]
    matches = [min(d,s) for d,s in zip(demand,supply)]
    j = matches.index(max(matches))
    context = f"{base} central tick"
    setup = f"At the three candidate prices [{series(prices)}] cents, buy limit sizes are [{series(buys)}] and sell limit sizes are [{series(sells)}] shares respectively. Orders can execute at their limit or better. The auction maximizes matched volume, choosing the lower price on ties."
    solve("auction-bids", "Demand at the center", "Easy", "shares", f"How many shares of demand are eligible at {base} cents?",
          "Include bids priced at or above the candidate price.",
          f"Combine {buys[1]} at the center with {buys[2]} at the high tick.", demand[1])
    solve("auction-volume", "Maximum matched volume", "Medium", "shares", "How many shares trade at the clearing price? Count a matched share once.",
          "At each tick use the smaller of cumulative supply and demand.",
          f"Cumulative demand is [{series(demand)}] and supply is [{series(supply)}]. The matched sizes are [{series(matches)}]. Take the maximum.", matches[j])
    solve("auction-imbalance", "Residual imbalance", "Medium", "shares", "What is the signed eligible imbalance at the clearing price, defined as demand minus supply?",
          "Locate the maximum-volume tick before subtracting eligible sizes.",
          f"Volumes are [{series(matches)}], so the price is {prices[j]}¢. Subtract supply {supply[j]} from demand {demand[j]}.", demand[j]-supply[j])
    solve("auction-residue", "Unexecuted buy orders", "Medium", "shares", "How many of all submitted buy shares remain unexecuted, including ineligible orders?",
          "Every match executes one buy share.",
          f"Total buy orders amount to {sum(buys)} shares. Deduct the maximum of the three volumes [{series(matches)}].", sum(buys)-matches[j])
    extra = 30 + i*12
    adjusted = [min(d+extra,s) for d,s in zip(demand,supply)]
    solve("auction-impact", "Impact of a new market buy", "Hard", "shares", f"A market buy of {extra} shares enters and is eligible at all three ticks. By how many shares does matched volume increase after reclearing?",
          "Add the market order to every demand total and recompute each minimum.",
          f"Candidate volumes change from [{series(matches)}] to [{series(adjusted)}]. Compare the two maxima.", max(adjusted)-max(matches))
    solve("auction-at-limit", "Marginal sell allocation", "Hard", "%", f"Suppose the auction price is fixed at {base} cents. Better-priced asks fill first. What percentage of the sell quantity at exactly {base} cents executes?",
          "Use the remaining eligible demand after executing lower asks.",
          f"After {sells[0]} shares at the low ask, {demand[1] - sells[0]} shares of demand remain for {sells[1]} at the center. Divide and scale by 100.", 100*(demand[1]-sells[0])/sells[1])

    topic = "Performance measurement"
    returns = [i+2, -3-i, 1+2*i, 5-i, -4, 2, i-1, -1]
    average = mean(returns)
    variance = pvariance(returns)
    context = f"{returns[0]} bps opening return"
    setup = f"Eight daily excess returns in basis points are [{series(returns)}]. Treat the eight days as the population."
    solve("downside-rms", "Downside deviation", "Medium", "bps", "What is the root mean square of returns after replacing all positive observations with zero?",
          "Keep zeroed days in the denominator.",
          f"Compute the square root of {sum(min(0,r)**2 for r in returns)} / 8.", sqrt(mean(min(0,r)**2 for r in returns)))
    solve("gain-loss", "Gross gain to loss ratio", "Medium", "×", "What is the ratio of summed positive returns to the absolute sum of negative returns?",
          "Sum the two sides separately and use the magnitude of the losing side.",
          f"Divide {sum(max(0,r) for r in returns)} by {sum(max(0,-r) for r in returns)}.", sum(max(0,r) for r in returns)/sum(max(0,-r) for r in returns))
    solve("annual-sharpe", "Annualized Sharpe ratio", "Hard", "×", "Assume independent days and 252 trading days per year. What is the annualized Sharpe ratio using population volatility?",
          "Divide the daily mean by daily standard deviation and multiply by √252.",
          f"The mean is {show(average)} bps and population variance is {show(variance)} bps². Compute {show(average)} × √(252 / {show(variance)}).", average*sqrt(252/variance))
    solve("trimmed", "Trim one day at each end", "Easy", "bps", "Remove one highest and one lowest observation. What is the mean of the remaining returns?",
          "Remove exactly one observation from each end even if tied.",
          f"From the total {sum(returns)}, subtract {max(returns)} and ({min(returns)}), then divide by six.", mean(sorted(returns)[1:-1]))
    solve("expected-shortfall", "Worst-quartile loss", "Medium", "bps", "What is the 25% historical expected shortfall, defined as the average loss on the worst two days? Report a positive loss.",
          "Sort returns from lowest to highest.",
          f"The bottom two returns are {series(sorted(returns)[:2])} bps. Negate their mean.", -mean(sorted(returns)[:2]))
    solve("tracking-budget", "Daily volatility budget", "Medium", "×", "What positive constant multiplier on all the returns would produce population volatility of 5 bps per day?",
          "Standard deviation scales with the absolute multiplier.",
          f"Divide the target 5 by the square root of daily variance {show(variance)}.", 5/sqrt(variance))


    topic = "Options parity"
    stock = 75 + i*5
    strike = stock + [-1, 4, -2, 6, 0, 3, -3, 1][i]
    present = strike - 1 - i*.25
    dividend = .5 + i*.25
    call = 7 + i*.5
    put = call - stock + dividend + present
    context = f"${stock} stock"
    setup = f"A stock is at ${stock}. A European call with strike ${strike} costs ${call}. The present values of the strike and known dividends before expiry are ${present} and ${dividend} respectively. Assume frictionless markets."
    solve("parity-put", "Price the matching put", "Medium", "$", "What is the fair price of the same-strike, same-expiry European put?",
          "Long call and short put replicate a forward struck at the option strike.",
          f"Use put = call − stock + PV(dividends) + PV(strike) = {call} − {stock} + {dividend} + {present}.", put)
    solve("parity-forward", "Forward delivery level", "Hard", "$", "What delivery price makes a new forward on one share expiring on that date worth zero today?",
          "Divide the stock net of dividend value by the discount factor inferred from the strike.",
          f"The discount factor is {present}/{strike}. Divide {stock} − {dividend} by that factor.", (stock-dividend)*strike/present)
    solve("parity-floor", "European call lower bound", "Medium", "$", "What lower bound on the call follows from a nonnegative put premium and a nonnegative call premium?",
          "A long call cannot be worth less than the corresponding forward’s positive value.",
          f"Take the larger of zero and {stock} − {dividend} − {present}.", max(0, stock-dividend-present))
    solve("conversion", "Mispriced conversion", "Hard", "$", f"A matching European put is offered at ${put-(i+1)/10:.2f}. Buy one share and this put and sell the call. How much is the guaranteed cash flow worth today in excess of the net initial outlay?",
          "The combination locks in the strike at expiry and receives dividends along the way.",
          f"Guaranteed cash flows have present value {present} + {dividend}. Subtract the outlay of {stock} + {put-(i+1)/10:.2f} − {call}.", (i+1)/10)
    solve("protective", "Cost of portfolio insurance", "Medium", "$", f"At parity, how much cash is needed to buy {long} shares and one matching European put per share?",
          "Find the put by parity, then include the cost of the shares.",
          f"Stock plus put costs call plus discounted strike and discounted dividends. Multiply {call} + {present} + {dividend} by {long}.", long*(call+present+dividend))
    solve("synthetic-straddle", "Fair straddle debit", "Medium", "$", "At parity, what is the combined cost per share of a long call and matching long put?",
          "Add the call premium to the parity-implied put.",
          f"Use twice the call price less the stock price plus both present values, 2 × {call} − {stock} + {present} + {dividend}.", call+put)

    topic = "Latency and fills"
    delay = [10, 14, 23, 32, 17, 22, 12, 35][i]
    ahead = [12, 53, 99, 150, 57, 153, 144, 170][i]
    throughput = 3 + i
    total = 40 + i*10
    context = f"{delay} μs latency"
    setup = f"Your {total}-share bid joins a FIFO queue behind {ahead} shares. A cancellation you send immediately takes {delay} microseconds to become effective. For every whole microsecond before then, {throughput} shares trade from the front. The final batch executes before cancellation."
    fill = min(total, max(0, delay*throughput-ahead))
    solve("late-cancel", "Shares filled in flight", "Medium", "shares", "How many of your shares fill before cancellation?",
          "Consume the queue ahead first and cap your fill by your order size.",
          f"The market trades {throughput*delay} shares. Subtract {ahead}, floor at zero and cap at {total}.", fill)
    solve("latency-budget", "Safe cancellation deadline", "Medium", "μs", "What is the largest whole-microsecond latency for which no part of your order would trade, assuming the same rate continues?",
          "The market can consume the full queue ahead without touching your bid.",
          f"Divide {ahead} by {throughput} and take the floor.", ahead//throughput)
    solve("latency-throughput", "Minimum rate for a full fill", "Hard", "shares/μs", "What constant whole number of shares traded per microsecond would be needed at minimum for a full fill before cancellation?",
          "Consume both the existing queue and your order within the latency window.",
          f"Round ({ahead} + {total}) / {delay} up to the next whole rate if fractional.", ceil((ahead+total)/delay))
    return questions


def drills():
    # Cycle through different desks before returning to a related calculation.
    for variant in range(8):
        exercises = case(variant)
        assert len(exercises) == 123
        for index in range(len(exercises)):
            yield exercises[(index * 37 + variant * 11) % len(exercises)]
    yield {
        "id": "desk-closeout", "title": "Close the book after a partial hedge",
        "topic": "Order execution", "difficulty": "Hard", "unit": "$",
        "question": "You buy 600 shares at $25.10 and sell 400 shares at $25.17. You close the remaining position by hitting bids of $25.08 for 120 shares and $25.05 for 100 shares in price order. Every share bought or sold costs 0.2¢ in fees. What is the final net dollar P&L?",
        "hint": "Use only the size needed at the last bid. Both sides incur fees.",
        "explanation": "The first sale earns $28. The last 200 shares lose 120 × $0.02 + 80 × $0.05 = $6.40. Fees are 1,200 × $0.002 = $2.40. Net P&L is $19.20.",
    }, 19.2
