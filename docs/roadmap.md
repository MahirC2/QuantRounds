# QuantRounds build order

The [problem bank](problems.md) has 20 C++ challenges. Learners can run their public examples in a browser or [submit a solution](grading.md) for server-side grading.

| Phase | Deliverable | State |
| --- | --- | --- |
| 1 | Next.js, React, TypeScript, Tailwind, shadcn/ui, Java 25, Spring Boot 4, Maven, CI and Compose definitions | Implemented |
| 2 | PostgreSQL, Flyway migrations, Spring Data JPA and Spring Security with GitHub and Google OAuth | Both [sign-in providers](accounts.md) verified locally |
| 3 | Searchable problem bank, individual challenge pages and managed content | Implemented with 20 challenges, six topics and 140 public cases |
| 4 | Monaco, isolated C++ submissions, Judge0 and a PostgreSQL-backed submission queue | Local WebAssembly service, Judge0 adapter and five private cases per challenge implemented |
| 5 | Submission history and progress by account | Local drafts, bookmarks and solved flags available |
| 6 | Learning roadmaps for C++, systems and trading engineering | Planned |
| 7 | Stripe subscriptions | Planned |
| 8 | Automated short-form marketing pipeline | Planned |
| 9 | Isolated native C++ benchmarking | Planned |

## Next milestone

Phase 5 adds account-scoped submission history and progress. Define retention and opt-in draft import before changing the current short-lived queue. Distinguish a public practice pass from a graded acceptance. Preserve the guest practice flow and existing problem URLs.

Keep Spring Boot as a modular monolith. Only isolated grading services may compile user submissions. The public deployment needs a separate execution host. Treat native latency benchmarking as a separate workload from correctness tests.
