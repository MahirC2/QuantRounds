# Submitting a C++ solution

Start the full stack from the repository root with `docker compose up -d --build`. Existing installations can keep their `.env` and PostgreSQL volume. Open [Market Data Gap](http://127.0.0.1:3000/problems/market-data-gap).

1. **Run tests** compiles in the browser, executes each of the seven public cases separately and shows the first difference. You can stop a run.
2. **Submit** sends a snapshot of the current C++20 draft to the API. Follow the Submission tab as it moves from queued to grading. All seven public and five hidden calls run in a single program. Keep the function signature and reset any global state between calls. Return the requested value and avoid printing extra output.
3. To check the full flow, submit the original starter, then open **Solution**, select **Load solution in editor** and submit again. The starter should receive **Wrong answer**. The reference should show **Accepted** with 12/12. Loading a solution replaces the draft, so save any work you want to keep first.
4. If you edit during grading, the result is labeled as belonging to an earlier draft. A refresh in the same tab can recover a pending job by ID. **Check status** polls an existing job without sending code again.

The server reports an aggregate verdict and pass count. A compiler error, crash, timeout or incorrect number of output lines yields zero passes. Use the browser tests for diagnostics. An accepted submission marks the problem solved. Signed-in users can reopen submitted code in [dashboard history](progress.md).

## Native execution

The [Judge0 Compose setup](judge0.md) runs Judge0 CE, native GCC, two workers, PostgreSQL and Redis locally. The API asks for CPU time and memory in addition to status and output. The editor and history show these measurements when available. Timings cover the full program across all cases and exclude compilation and queue wait. Older results and the bundled WebAssembly service omit them.

### Order book benchmark

The [C++ Performance Lab](http://127.0.0.1:3000/learn/performance-lab) introduces a map-based order book to optimize. Native submissions for **Optimize Order Book Updates** check the 12 regular cases and validate the candidate against a separate map implementation on a fixed 32,768-update tape. The harness checks the changed level at each update and both books at intervals. It starts timing after these checks pass.

The two books run on the same worker in one job. The harness warms both books, then runs three paired trials and alternates which book goes first. Each trial starts with fresh books. A bulk pass measures throughput and a separate pass measures the nearest-rank p99 of individual update calls, including clock overhead. The Submission tab shows the median and individual trials. This is a local comparison and readings can vary across runs and machines.

The native Compose profile enables `JUDGE0_BENCHMARKS_ENABLED` for its native C++20 compiler. Browser runs and the default WebAssembly grader continue to provide correctness feedback on their usual cases. To verify the native benchmark end to end after starting the stack, run `node scripts/test-judge0.mjs 3000 order-book-performance`.

## Default WebAssembly execution

Compose starts a separate [local grader](../grader) with the pinned Clang WebAssembly toolchain. It implements the small subset of the [Judge0 CE submission API](https://ce.judge0.com/) used by Spring. No external account or API key is required. The default setup sends code only to this local stack.

The grader runs as a non-root user on an internal network with no host port, a read-only container filesystem, no added capabilities, 1 GiB of container memory and 1.5 CPUs. Each submission gets a fresh worker with in-memory WebAssembly compilation and execution. The worker receives no application credentials. Compilation has 60 seconds to complete. A compile deadline is a grader failure. The guest program has 3 seconds of wall time, 128 MiB of WebAssembly memory and 16 KiB of combined output. This is a development environment. Before accepting public traffic, isolate execution on dedicated infrastructure, require accounts, add perimeter rate limits and review the execution environment and data retention policy.

With a frontend alone, public tests still work. For an independently started Spring API, configure `JUDGE0_URL` or submissions return 503. Guest access is disabled by default outside Compose.

## Using an external Judge0 service

Point the backend at an operator-controlled Judge0 instance only if it is authorized to receive the learner’s code and the hidden **inputs**. Use HTTPS for remote traffic. Check the instance’s `/languages` for a C++ compiler that supports `-std=c++20`. The local service uses ID 54. Language IDs and compiler versions can differ across installations.

| Root environment variable | Purpose |
| --- | --- |
| `JUDGE0_URL` | Service base URL without `/submissions`. Blank selects the local service in Compose. |
| `JUDGE0_CPP_LANGUAGE_ID` | C++20 language ID, default 54 |
| `JUDGE0_AUTH_TOKEN` | Optional server-side `X-Auth-Token` value. Leave blank for the bundled service. |
| `SUBMISSIONS_ALLOW_GUESTS` | Defaults to `true` in local Compose. Set to `false` to require sign-in. |

Run `docker compose up -d --force-recreate api` after changing external settings. The adapter sends a Base64 program to `POST /submissions?base64_encoded=true&wait=false`, polls the returned token, and requests status, stdout, time and memory. The remote instance must accept the compiler option, disabled networking, a 2-second CPU limit, 3-second wall limit, 131072 KiB memory and 16 KiB file limit. The API never sends the answer key. It compares output lines itself and withholds diagnostics, tokens, generated code and individual hidden results. A remote service may retain its copy of the program. Use a service with appropriate isolation and retention settings.

## Queue and session behavior

The browser sends same-origin requests through Next.js. Spring enforces CSRF on creation and checks account ownership or a guest identifier stored in the HTTP session. A new guest session cannot read a previous session’s jobs. The client cannot choose an owner, grading endpoint, flags or expected answers.

| Request | Result |
| --- | --- |
| `POST /api/submissions` with `X-CSRF-TOKEN` and JSON `{ "slug": "...", "source": "..." }` | 202 with `id`, `slug`, `status`, `passed` and `total`. Finished jobs may also have `timeMs` and `memoryKiB`. |
| `GET /api/submissions/{id}` | 200 with the same fields for the owner. An unknown or inaccessible ID returns 404 for another valid session. |

The source cap is 32 KiB UTF-8 and the request cap is 128 KiB. The PostgreSQL queue accepts at most one active job per owner, ten submissions per owner per minute and sixteen active jobs overall. Overload returns 429. Each API instance claims work with `FOR UPDATE SKIP LOCKED`, commits the claim and contacts the grader outside the transaction. The local grader accepts one job at a time. Use one API replica for this setup.

Queue entries capture the full grading program and expected output. The worker clears both fields on completion or expiry. Cleanup removes guest verdicts after one day. Signed-in submissions keep the original learner code and verdict in PostgreSQL for account history. A queue wait over three minutes or an abandoned running job over 100 seconds fails closed. The API never automatically resends a possibly executed job. For a grader failure, check `docker compose ps` and `docker compose logs --tail 40 api grader`. Keep logs private.

## Adding grading cases

Use a file named for each slug under [backend/src/main/resources/grading](../backend/src/main/resources/grading). Set `functionName` to match the public challenge. Supply five distinct cases with integer or array inputs and decimal expected outputs, using the public format. Cases must differ from the public examples. Private means withheld from the learner-facing API and web bundle. Anyone with repository or backend image access can read the files.

Run `node --test backend/src/test/verify-grading.mjs` from the repository root after installing frontend dependencies. It verifies all public and private calls using trusted reference solutions in WebAssembly. Rebuild the API to publish updates. These cases establish correctness for the supplied inputs. Use the dedicated order book benchmark for local performance comparisons.
