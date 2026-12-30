# QuantRounds build order

The [problem bank](problems.md) has 24 C++ challenges. Learners can run their public examples in a browser or [submit a solution](grading.md) for server-side grading.

QuantRounds has practice paths for Quant Developers and Quant Traders. Learners verify results, reproduce failures, measure trade-offs, and explain decisions with evidence. The next release makes it easier to choose a role and find the right practice using the exercises already available.

| Phase | Deliverable | State |
| --- | --- | --- |
| 1 | Next.js, React, TypeScript, Tailwind, shadcn/ui, Java 25, Spring Boot 4, Maven, CI and Compose definitions | Implemented |
| 2 | PostgreSQL, Flyway migrations, Spring Data JPA and Spring Security with GitHub and Google OAuth | Both [sign-in providers](accounts.md) verified locally |
| 3 | Searchable problem bank, individual challenge pages and managed content | Implemented with 20 challenges, six topics and 140 public cases |
| 4 | Monaco, isolated C++ submissions, Judge0 and a PostgreSQL-backed submission queue | Local WebAssembly service, Judge0 adapter and five private cases per challenge implemented |
| 5 | Submission history and progress by account | [Dashboard, history, synced drafts, bookmarks and progress](progress.md) implemented |
| 5.5 | Native C++20 execution with self-hosted Judge0 | [Local Judge0 setup](judge0.md), two workers and execution metrics |
| 6 | Quant Developer Path, HRT prep, timed C++ assessment, Market Data Capstone and two production debugging exercises | Implemented |
| 7 | Quant Developer learner pilot and exercise improvements | Deferred |
| 8 | C++ Performance Lab and HFT specialization | First lab implemented |
| 9 | Quant Trader Path and single-player market-making simulator | First path and scenario implemented |
| 10 | Learn role chooser and guided practice playlists | Next |
| 11 | Quant Research Path and strategy validation lab | Planned |
| 12 | Scheduled review for missed questions | Planned |
| 13 | Free and paid plans with Stripe subscriptions | Planned |
| 14 | Repeatable learner acquisition and short-form marketing | Planned |

## Quant Developer Path

Open [Learn](http://127.0.0.1:3000/learn) for short lessons and ordered exercises in C++ Performance, Market Data & Networking, and Exchange Mechanics. **Continue** on Learn and the dashboard opens the first published exercise without an accepted submission. Guest progress stays in the browser and signed-in progress follows the account. Opening an exercise from Learn keeps the path order in the editor.

The [HRT software engineering prep guide](http://127.0.0.1:3000/learn/hrt-software-engineering) groups original practice by coding, debugging, and technical design. It uses the same solved status as the problem bank, so an accepted submission counts in both the guide and the main path.

The [timed coding assessment](http://127.0.0.1:3000/learn/assessment) includes two C++ problems and a single 45-minute practice clock. The clock and assessment drafts stay in the current browser, including after a reload. Submit each solution before the round ends. Review shows the last submission per problem and keeps any unsubmitted draft available. A submission in the grader can finish after the clock expires.

The [Market Data Capstone](http://127.0.0.1:3000/learn/market-data-capstone) is the final path exercise. Play or step through a synthetic feed and recover each missing sequence. The book applies buffered updates in order when a gap closes. Open the linked C++ problem to implement checkpoint recovery and price-band depth. Judge0 checks seven public and five private cases, and an accepted result completes the capstone.

[The Bid That Came Back](http://127.0.0.1:3000/learn/market-data-debugging) follows the capstone. Step through the incident, then check a regression case against the starter and corrected C++ handlers in the browser. Use the trace to explain the fix and submit a patch against unseen deliveries. Regression inputs and incident notes stay in the current browser.

After the first patch is accepted, learners can continue to [The Book That Never Caught Up](http://127.0.0.1:3000/learn/market-data-debugging/recovery). Compare the expected and observed sequence and buffer after each arrival, reproduce the failure with two gaps, and patch the recovery handler. Both incidents are also available from the Quant Developer Path.

## Phase details

### 7. Quant Developer learner pilot

Start 3–5 learners with **The Bid That Came Back**. Observe where they need help tracing the first divergence, writing a regression case, or explaining their fix. Record how many reach an accepted patch and choose to open **The Book That Never Caught Up**. Use the sessions to refine the exercises and the explanation prompts in the Performance Lab.

### 8. C++ Performance Lab

The [C++ Performance Lab](http://127.0.0.1:3000/learn/performance-lab) starts the HFT specialization with **Optimize Order Book Updates**. Learners improve a correct map-based starter. Native Judge0 checks correctness before comparing the baseline and candidate over three paired trials on a fixed order-book update workload. Results include throughput, p99 update latency, and a prompt to explain the measured trade-offs.

### 9. Quant Trader Path and trading simulator

The [Quant Trader Path](http://127.0.0.1:3000/learn/quant-trader) has six drills on probability, expected value, and inventory risk. In the [Market-Making Simulator](http://127.0.0.1:3000/learn/quant-trader/market-making), learners quote through 15 rounds of balanced flow, sell pressure, and a rebound. Outside liquidity at better or equal prices fills ahead of the learner. Quotes last one round and either side may be left off. The simulator enforces a 12-share inventory limit and closes the remaining position against the final book, so the ending P&L includes the cost of unwinding. Replay the same tape to compare quote policies using fills, peak inventory, and drawdown.

### 10. Learn role chooser and practice playlists

Make [Learn](http://127.0.0.1:3000/learn) the entry point for **Quant Developer** and **Quant Trader**. Give each role a clear place to start and a way to resume practice. Use existing exercise and drill progress to guide learners to the next item.

- **Market Data Recovery** starts with Market Data Gap, then moves through the Market Data Capstone, The Bid That Came Back, and The Book That Never Caught Up.
- **Trading Fundamentals** starts with probability and expected value, moves through inventory risk, and ends in the Market-Making Simulator.

### 11. Quant Research Path and strategy validation lab

Pair introductory statistics and data analysis with one practical exercise. Give learners a dataset and ask whether a proposed signal survives realistic costs and an unseen period. Ask them to check for look-ahead bias and overfitting, document their validation method, and justify the conclusion. Finding that the signal fails is a valid outcome.

### 12. Scheduled review for missed questions

Start with missed Quant Trader drills. Bring them into a short review queue, ask learners to solve them again before showing the explanation, and schedule the next attempt based on how they answered. Keep review results available alongside the role's learning progress.

### 13. Subscriptions

Use learner feedback to choose what belongs in free practice and which advanced labs or assessments warrant a paid plan. Validate demand and pricing before implementing Stripe checkout and subscription access.

### 14. Marketing

Use examples from exercises that learners complete and return to. Test short-form content and track whether it leads to practice starts and repeat visits. Automate the workflow once it produces repeatable results.

Persistent multiplayer, public ratings, larger capstones, verified portfolios, competitions, and employer partnerships can follow as the learning tracks mature.

## Assessment design

- **Timed practice** lets candidates practice working independently under interview conditions. Treat it as self-directed practice.
- **AI-assisted practice** uses hidden cases, repeatable measurements, and short explanations to assess the result.
- **Auditing** gives learners a plausible flawed implementation or result. The debugging exercises already ask learners to reproduce a fault and defend a fix. Later exercises can apply the same approach to AI-generated code and backtests.

Keep Spring Boot as a modular monolith. Only isolated grading services may compile user submissions. The public deployment needs a separate execution host. Phase 5.5 reports whole-run CPU time and memory. Phase 8 uses a dedicated harness to measure per-update latency.
