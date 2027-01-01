# QuantRounds

A practice site for quant developer and trader interviews with 702 C++ challenges and 2,000 graded Trading questions.

Start with **Market Data Gap**, where receiving messages 101, 102, and 104 should flag 103. Run the starter code to see the failing cases, implement the function, then compare your approach with the reference solution. All challenges work as a guest. Accounts support optional GitHub and Google sign-in.

## Run locally

For the complete stack, copy [.env.example](.env.example) to `.env` at the repository root and set `POSTGRES_PASSWORD` to a private random value. Leave both provider pairs empty for guest mode, or follow the [sign-in setup](docs/accounts.md). Run `docker compose up --build`. Compose starts PostgreSQL 17, Spring Boot, Next.js and a separate C++ grading service. Existing installations can keep their `.env` and run `docker compose up -d --build` to apply the migrations and start the grader. Stop the stack with `docker compose down`. The named volume retains the database.

Open [QuantRounds](http://127.0.0.1:3000), the [problem bank](http://127.0.0.1:3000/problems) or the [first exercise](http://127.0.0.1:3000/problems/market-data-gap). Use the same hostname as `APP_PUBLIC_URL` for the whole sign-in flow.

The [Quant Trader Path](http://127.0.0.1:3000/learn/quant-trader) includes numerical drills and a browser-based market-making simulator. The [Coinbase Exchange lab](http://127.0.0.1:3000/learn/quant-trader/exchange-lab) uses practice BTC-USD books to teach price-time priority, fill prices, and partial fills.

[Stripe billing](docs/billing.md) is optional. When configured, Free includes 200 Trading questions and 12 C++ challenges, and Pro opens the full bank and native benchmarks. With billing disabled, the full bank stays open for local practice.

### Native C++20 with Judge0

For native Linux grading on x86-64, start Docker Desktop in Linux container mode. Keep your existing `.env` and run the following command from the repository root.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\judge0.ps1 up
```

The [Judge0 guide](docs/judge0.md) covers requirements, verification, resource limits and switching back. The script checks native compilation before starting QuantRounds with Judge0. Use it for subsequent starts too. Plain `docker compose up` selects the default WebAssembly grader. **Run tests** always runs in the browser.

For development, run the two services independently. Guest practice works with just the frontend, which reads the bundled public problems by default. To use the PostgreSQL catalog during local development, set `BACKEND_URL=http://127.0.0.1:8080` in the web server environment. Compose already configures this.

### Web

Use Node.js 24 and npm. Check `node --version` first. The frontend pins the major version in `.nvmrc`.

```sh
cd frontend
npm ci
npm run dev
```

The Next.js App Router serves the practice pages, fonts, Monaco editor and Clang assets. The dev and build scripts copy the editor, compiler and notices from dependencies into ignored folders under `public/`. No compiler or external account is needed on the learner’s machine.

### API

Use a JDK 25 installation and point `JAVA_HOME` to it. The Maven wrapper downloads Maven on first use. Provide an empty PostgreSQL 17 database named `quantrounds` owned by the `quantrounds` role. Export its password as `SPRING_DATASOURCE_PASSWORD` in the API process. Flyway applies the versioned schema on startup.

```powershell
Set-Location backend
.\mvnw.cmd spring-boot:run
```

On Linux and macOS run `sh ./mvnw spring-boot:run` in `backend/`.

Open [the frontend health endpoint](http://127.0.0.1:3000/api/health) to verify the full path to Spring Boot. A healthy API returns HTTP 200 with `{"status":"UP","service":"quantrounds-api"}`. The frontend responds with HTTP 503 if it cannot verify the API.

| Variable | Read by | Default |
| --- | --- | --- |
| `BACKEND_URL` | Next.js server | Bundled problems, `http://127.0.0.1:8080` for accounts and health |
| `SPRING_DATASOURCE_URL` | Spring Boot | `jdbc:postgresql://127.0.0.1:5432/quantrounds` |
| `SPRING_DATASOURCE_USERNAME` | Spring Boot | `quantrounds` |
| `SPRING_DATASOURCE_PASSWORD` | Spring Boot | Required for the local database |
| `APP_PUBLIC_URL` | Spring Boot | `http://127.0.0.1:3000` |
| `PORT` | Spring Boot | `8080` |
| `PORT` | Next.js | `3000` |

Set port overrides separately for the two processes. Compose uses its internal service address for `BACKEND_URL`.

## Practice workspace

Search 24 problems by title, summary and topic. Combine difficulty, topic, status and bookmark filters. Share a filtered URL or open a problem and step through the matching results in the editor.

Open the [dashboard](http://127.0.0.1:3000/dashboard) for progress by topic and a shortcut back to practice. Guests keep drafts and bookmarks in their browser. Signing in adds synced drafts and bookmarks, submission history with saved code, acceptance rate, a daily streak and an activity calendar. [Account progress](docs/progress.md) explains guest imports, conflicts and retention.

| Topic | Example | Difficulty |
| --- | --- | --- |
| Market Data | Market Data Gap | Easy |
| Trading Systems | Position Limits | Easy |
| Performance | Latency Percentile | Medium |
| Data Structures | LRU Cache Misses | Medium |
| Order Books | Auction Clearing Price | Hard |
| Networking | Packet Reassembly | Hard |

Each exercise has seven public cases, a hint and a worked C++20 solution. Desktop uses Monaco. Narrow screens use a plain code field. If local storage is unavailable, guest changes last only for the current page session.

**Run tests** compiles in the browser. Passing every public case marks the problem **Practiced**. Signed-in drafts sync independently of test runs. On first run, a Web Worker loads about 30 MB of compiler assets. It compiles the function and a small harness to WebAssembly using Clang. Each public case starts in a fresh WASI instance. The UI compares printed integers with expected values and highlights the first failure. The worker can be stopped and has time and output limits.

**Submit** sends the draft to the API for queued grading on seven public and five hidden cases. A graded attempt marks a problem **Attempted** until an **Accepted** verdict marks it **Solved**. All calls in a submission run in one process. Avoid carrying global state between calls. The [C++ Performance Lab](http://127.0.0.1:3000/learn/performance-lab) adds a workload check and reports throughput and p99 latency when submitted through native Judge0. [Grading and benchmark details](docs/grading.md)

## Verify changes

Run these commands in `frontend/` after `npm ci`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

The tests load the same worker script and WASM compiler used in the browser. They check every public example, the problem catalog, filters, compiler diagnostics, output limits, cancellation, the health probe and the account proxy. The production start script prepares the static assets for Next.js standalone mode.

From the repository root, run `node --test backend/src/test/verify-grading.mjs` after installing frontend dependencies to check every public and private case. Run `npm ci` and `npm test` in `grader/` to verify the local service.

For the backend, create a separate database named `quantrounds_test` with the same owner and credentials. In your test shell, set `SPRING_DATASOURCE_URL` to `jdbc:postgresql://127.0.0.1:5432/quantrounds_test`. Run `.\mvnw.cmd verify` on Windows or `sh ./mvnw verify` on Linux and macOS from `backend/`. Tests exercise migrations, concurrent account creation, HTTP sessions and logout without using live provider credentials.

## Where to work

- [Challenge files](frontend/content/problems) and [how to publish them](docs/problems.md)
- [Workspace](frontend/src/components/workspace.tsx) and [editor](frontend/src/components/code-editor.tsx)
- [Runner and harness](frontend/src/lib/runner.ts) and [compiler worker](frontend/public/runner.js)
- [Submission queue and Judge0 adapter](backend/src/main/java/com/quantrounds/submission) and [local grader](grader)
- [Spring Boot application](backend/src/main/java/com/quantrounds)
- [Sign-in and session setup](docs/accounts.md) and [database migrations](backend/src/main/resources/db/migration)
- [Build plan](docs/roadmap.md) and [artwork source notes](docs/artwork.md)
