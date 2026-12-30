# QuantRounds build order

The [problem bank](problems.md) has 23 C++ challenges. Learners can run their public examples in a browser or [submit a solution](grading.md) for server-side grading.

| Phase | Deliverable | State |
| --- | --- | --- |
| 1 | Next.js, React, TypeScript, Tailwind, shadcn/ui, Java 25, Spring Boot 4, Maven, CI and Compose definitions | Implemented |
| 2 | PostgreSQL, Flyway migrations, Spring Data JPA and Spring Security with GitHub and Google OAuth | Both [sign-in providers](accounts.md) verified locally |
| 3 | Searchable problem bank, individual challenge pages and managed content | Implemented with 20 challenges, six topics and 140 public cases |
| 4 | Monaco, isolated C++ submissions, Judge0 and a PostgreSQL-backed submission queue | Local WebAssembly service, Judge0 adapter and five private cases per challenge implemented |
| 5 | Submission history and progress by account | [Dashboard, history, synced drafts, bookmarks and progress](progress.md) implemented |
| 5.5 | Native C++20 execution with self-hosted Judge0 | [Local Judge0 setup](judge0.md), two workers and execution metrics |
| 6 | Learning roadmaps for C++, systems and trading engineering | Quant Developer Path implemented |
| 7 | Stripe subscriptions | Planned |
| 8 | Automated short-form marketing pipeline | Planned |
| 9 | Isolated native C++ benchmarking | Planned |

## Quant Developer Path

Open [Learn](http://127.0.0.1:3000/learn) for short lessons and ordered exercises in C++ Performance, Market Data & Networking, and Exchange Mechanics. **Continue** on Learn and the dashboard opens the first published exercise without an accepted submission. Guest progress stays in the browser and signed-in progress follows the account. Opening an exercise from Learn keeps the path order in the editor.

The [HRT software engineering prep guide](http://127.0.0.1:3000/learn/hrt-software-engineering) groups original practice by coding, debugging, and technical design. It uses the same solved status as the problem bank, so an accepted submission counts in both the guide and the main path.

The [timed coding assessment](http://127.0.0.1:3000/learn/assessment) includes two C++ problems and a single 45-minute practice clock. The clock and assessment drafts stay in the current browser, including after a reload. Submit each solution before the round ends. Review shows the last submission per problem and keeps any unsubmitted draft available. A submission in the grader can finish after the clock expires.

The [Market Data Capstone](http://127.0.0.1:3000/learn/market-data-capstone) is the final path exercise. Play or step through a synthetic feed and recover each missing sequence. The book applies buffered updates in order when a gap closes. Open the linked C++ problem to implement checkpoint recovery and price-band depth. Judge0 checks seven public and five private cases, and an accepted result completes the capstone.

[The Bid That Came Back](http://127.0.0.1:3000/learn/market-data-debugging) follows the capstone. Step through the incident, then check a regression case against the starter and corrected C++ handlers in the browser. Use the trace to explain the fix and submit a patch against unseen deliveries. Regression inputs and incident notes stay in the current browser.

After the first patch is accepted, learners can continue to [The Book That Never Caught Up](http://127.0.0.1:3000/learn/market-data-debugging/recovery). Compare the expected and observed sequence and buffer after each arrival, reproduce the failure with two gaps, and patch the recovery handler. Both incidents are also available from the Quant Developer Path.

Keep Spring Boot as a modular monolith. Only isolated grading services may compile user submissions. The public deployment needs a separate execution host. Phase 5.5 reports whole-run CPU time and memory. Phase 9 needs a separate workload for repeatable latency benchmarks.
