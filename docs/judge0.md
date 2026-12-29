# Native Judge0 on Docker Desktop

Use the native stack to check C++20 solutions with a Linux x86-64 compiler. This profile is for local development with trusted test code. It uses [Judge0 CE 1.13.1](https://github.com/judge0/judge0/releases/tag/v1.13.1) and a separate GCC 14 toolchain. The default Compose stack still runs WebAssembly. Both support the existing problem bank.

## Start and verify

Use Docker Desktop in Linux container mode on x86-64. The first build downloads a large Judge0 image with several language runtimes. Allow room for image layers and the toolchain. Keep the app's existing `.env` as described in [the README](../README.md). From the repository root in PowerShell, run the following command.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\judge0.ps1 up
```

This creates ignored, local-only credentials in `.env.judge0`. It checks the compiler through Judge0, then starts the web and API services. Rebuilding the API may require signing in again. Flyway V5 adds nullable CPU time and peak memory columns to the existing submission table. Your application database volume is preserved.

Open [Market Data Gap](http://127.0.0.1:3000/problems/market-data-gap). Press **Submit** with the starter, then submit the reference solution. Expect **Wrong answer** and **Accepted** respectively. Check the execution measurements below the verdict. **Run tests** always uses browser WebAssembly for the seven public cases.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\judge0.ps1 status
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\judge0.ps1 verify
```

The verification job calls the [Judge0 submissions API](https://ce.judge0.com/) on the internal network. Its C++20 program requires a Linux x86-64 target and uses `std::popcount`. It checks the output, time and memory and deletes the temporary submission.

The image registers the empty queue at startup. It also patches the CE 1.13.1 `/workers` health check to ignore expired Redis heartbeats without unregistering workers. The original check searches the API container for process IDs that only exist in the worker container.

For a full application test, use Node.js 24 in a local development stack with guest submissions enabled. No npm install is needed. The test uses two fresh guest sessions, sends concurrent starter and reference submissions and checks a deliberate compiler error. Add `--all` to try all 20 reference solutions, with a pause for the per-owner submission quota.

```powershell
node scripts/test-judge0.mjs 3000
node scripts/test-judge0.mjs 3000 --all
```

## How it runs

1. Next.js passes a submission to Spring Boot. The API checks the session, CSRF token and queue limits. Two Spring worker slots can claim separate PostgreSQL jobs concurrently.
2. Spring constructs one program per submission with seven public and five hidden calls. Judge0 receives the program and execution limits. The expected answers stay with Spring.
3. Judge0 queues work in Redis. Two Resque workers use [Judge0's isolate job](https://github.com/judge0/judge0/blob/v1.13.1/app/jobs/isolate_job.rb) to compile and execute. Only language ID `1054` is seeded in this private database. The compiler uses GCC 14 with `-std=c++20 -O2 -pthread -static` and musl. The original CE image's older C++ language IDs are separate from this configuration.
4. Spring polls the token and compares each output line. It returns a verdict, pass count and available measurements. The app requests deletion of completed Judge0 jobs. This is best effort. The private Judge0 database and Redis use temporary storage and are separate from the application database. Stopping those services removes outstanding work and leftover Judge0 copies. [Account history](progress.md) keeps its own signed-in submissions.
5. CPU milliseconds and peak resident memory in KiB cover the entire run, including the test harness. Queueing and compilation are excluded. Tiny runs can round to zero. These values vary with the environment and are unsuitable for nanosecond comparisons.

## Isolation and limits

The API reaches Judge0 over an internal Docker network. Only the Judge0 services join the private job network. There are no published Judge0, Redis or grading database ports. Judge0 uses authentication and restricts submissions to the configured native compiler. Callbacks, network access from submissions, additional files and custom command-line arguments are disabled. Keep credentials and container logs private.

The worker requires `SYS_ADMIN` inside its Linux container so isolate can create namespaces. It runs without host mounts, the Docker socket or the application's credentials. Treat this capability as sensitive. Keep this deployment local. Move native execution to a dedicated, disposable execution host and review the sandbox before allowing public traffic.

On cgroup v2, the profile uses Judge0's per-process CPU and memory settings, retaining isolate without modifying host boot settings. The submission requests two CPU seconds per process, three seconds of wall time, a per-process 128 MiB memory limit, up to eight processes or threads, and a 16 KiB file limit. A two-CPU, 2 GiB worker-container budget covers both slots. Compilation has separate limits.

## Stop or switch back

Use this command to stop the native stack while keeping the application volume.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\judge0.ps1 down
```

Run the native `up` command again to restart it. To switch back to the WebAssembly grader, run `docker compose up -d --build` after the native stack is down. Avoid `down -v` because it deletes the application database volume.

If setup fails, check the status command and Docker Desktop's free disk and memory. A failed compiler or execution check stops startup before switching the API. For private diagnostics, inspect only the relevant service logs locally. Keep the same `.env.judge0` file for the lifetime of the native stack.
