# QuantRounds

A C++ practice site for quant developer and high-frequency trading interviews.

Start with **Market Data Gap**, where receiving messages 101, 102, and 104 should flag 103. Run the starter code to see the failing cases, implement the function, then compare your approach with the reference solution. All challenges work as a guest. Accounts support optional GitHub and Google sign-in.

## Run locally

For the complete stack, copy [.env.example](.env.example) to `.env` at the repository root and set `POSTGRES_PASSWORD` to a private random value. Leave both provider pairs empty for guest mode, or follow the [sign-in setup](docs/accounts.md). Run `docker compose up --build`. Compose starts PostgreSQL 17, Spring Boot and Next.js. Stop the stack with `docker compose down`. The named volume retains the database.

Open [QuantRounds](http://127.0.0.1:3000) or the [first exercise](http://127.0.0.1:3000/problems/market-data-gap). Use the same hostname as `APP_PUBLIC_URL` for the whole sign-in flow.

For development, run the two services independently. Guest practice works with just the frontend.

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
| `BACKEND_URL` | Next.js server | `http://127.0.0.1:8080` |
| `SPRING_DATASOURCE_URL` | Spring Boot | `jdbc:postgresql://127.0.0.1:5432/quantrounds` |
| `SPRING_DATASOURCE_USERNAME` | Spring Boot | `quantrounds` |
| `SPRING_DATASOURCE_PASSWORD` | Spring Boot | Required for the local database |
| `APP_PUBLIC_URL` | Spring Boot | `http://127.0.0.1:3000` |
| `PORT` | Spring Boot | `8080` |
| `PORT` | Next.js | `3000` |

Set port overrides separately for the two processes. Compose uses its internal service address for `BACKEND_URL`.

## Practice workspace

| Problem | Focus | Difficulty |
| --- | --- | --- |
| Market Data Gap | Detect lost messages | Easy |
| Tightest Spread | Compare valid quotes | Easy |
| Latency Percentile | Select a nearest-rank sample | Medium |
| Ring Buffer Overruns | Handle wraparound and overwrites | Medium |
| Sweep the Book | Fill buy orders across price levels | Hard |

Each exercise has seven public cases, a hint and a worked C++20 solution. Desktop uses Monaco. Narrow screens use a plain code field. Drafts, bookmarks and completion flags stay in the browser for the current origin. If local storage is unavailable, changes last only for the current page session.

**Execution model.** On first run, a Web Worker loads about 30 MB of compiler assets from this application. It compiles the submitted function and a small harness to WebAssembly using Clang. Each case starts in a fresh WASI instance. The UI compares printed integers with expected values and highlights the first failure. The worker can be stopped and has time and output limits. No submitted code goes to the Java service.

The guest runner checks correctness on public examples. It has no hidden grading, server-side history or native performance measurements. Large allocations can still exhaust browser memory. A passing result is local practice feedback.

## Verify changes

Run these commands in `frontend/` after `npm ci`.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

The tests load the same worker script and WASM compiler used in the browser. They check all 35 expected values, compiler diagnostics, output limits, cancellation, the health probe and the account proxy. The production start script prepares the static assets for Next.js standalone mode.

For the backend, create a separate database named `quantrounds_test` with the same owner and credentials. In your test shell, set `SPRING_DATASOURCE_URL` to `jdbc:postgresql://127.0.0.1:5432/quantrounds_test`. Run `.\mvnw.cmd verify` on Windows or `sh ./mvnw verify` on Linux and macOS from `backend/`. Tests exercise migrations, concurrent account creation, HTTP sessions and logout without using live provider credentials.

## Where to work

- [Problem definitions, test cases and solutions](frontend/src/lib/problems.ts)
- [Workspace](frontend/src/components/workspace.tsx) and [editor](frontend/src/components/code-editor.tsx)
- [Runner and harness](frontend/src/lib/runner.ts) and [compiler worker](frontend/public/runner.js)
- [Spring Boot application](backend/src/main/java/com/quantrounds)
- [Sign-in and session setup](docs/accounts.md) and [database migrations](backend/src/main/resources/db/migration)
- [Build plan](docs/roadmap.md) and [artwork source notes](docs/artwork.md)
