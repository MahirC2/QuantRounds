# QuantRounds build order

The [problem bank](problems.md) has 20 C++ challenges. Guests and signed-in learners can run their public examples in a browser using WebAssembly.

| Phase | Deliverable | State |
| --- | --- | --- |
| 1 | Next.js, React, TypeScript, Tailwind, shadcn/ui, Java 25, Spring Boot 4, Maven, CI and Compose definitions | Implemented |
| 2 | PostgreSQL, Flyway migrations, Spring Data JPA and Spring Security with GitHub and Google OAuth | Both [sign-in providers](accounts.md) verified locally |
| 3 | Searchable problem bank, individual challenge pages and managed content | Implemented with 20 challenges, six topics and 140 public cases |
| 4 | Monaco, isolated C++ submissions, Judge0 and a PostgreSQL-backed submission queue | Editor and browser-only practice available |
| 5 | Submission history and progress by account | Local drafts, bookmarks and solved flags available |
| 6 | Learning roadmaps for C++, systems and trading engineering | Planned |
| 7 | Stripe subscriptions | Planned |
| 8 | Automated short-form marketing pipeline | Planned |
| 9 | Isolated native C++ benchmarking | Planned |

## Next milestone

Phase 4 adds a server-side submission queue and a Judge0 integration for isolated C++ grading. Keep the fast browser-based practice loop and existing problem URLs. Keep grading cases separate from public examples. Account-based progress and importing local drafts belong to Phase 5.

Keep Spring Boot as a modular monolith. Future code submissions need an isolated execution service and server-owned test cases. The API should never compile arbitrary source in its own process or on the application host. Treat native latency benchmarking as a separate workload from correctness tests.
