# QuantRounds build order

The current milestone establishes the monorepo, web app and API. A guest preview exercises the intended coding workflow using public examples and local WebAssembly. It can run independently while the production services are built in order.

| Phase | Deliverable | State |
| --- | --- | --- |
| 1 | Next.js, React, TypeScript, Tailwind, shadcn/ui, Java 25, Spring Boot 4, Maven, CI and Compose definitions | Implemented |
| 2 | PostgreSQL, Flyway migrations, Spring Data JPA and Spring Security with GitHub and Google OAuth | Next |
| 3 | Searchable problem bank, individual challenge pages and managed content | Five static challenges in guest preview |
| 4 | Monaco, isolated C++ submissions, Judge0 and a PostgreSQL-backed submission queue | Editor and browser-only practice available |
| 5 | Submission history and progress by account | Local drafts, bookmarks and solved flags available |
| 6 | Learning roadmaps for C++, systems and trading engineering | Planned |
| 7 | Stripe subscriptions | Planned |
| 8 | Automated short-form marketing pipeline | Planned |
| 9 | Isolated native C++ benchmarking | Planned |

## Next milestone

Keep the public practice links accessible without sign-in. Introduce an account with a stable internal ID and a separate provider identity. Verify migrations against a real PostgreSQL instance and test anonymous, authenticated and signed-out requests before associating any saved work with an account.

Keep Spring Boot as a modular monolith. Future code submissions need an isolated execution service and server-owned test cases. The API should never compile arbitrary source in its own process or on the application host. Treat native latency benchmarking as a separate workload from correctness tests.
