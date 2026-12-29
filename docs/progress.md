# Progress and submission history

Open the [dashboard](http://127.0.0.1:3000/dashboard) from the main navigation. Choose a status, topic or **Saved** to open that part of the problem bank.

## How progress is counted

| Status | What it means |
| --- | --- |
| Solved | At least one submission was accepted on all public and hidden cases. Later failures preserve the solve. |
| Attempted | A submission was graded, with no acceptance yet. |
| Practiced | All public cases passed in the browser, with no graded attempt yet. |
| Not started | No public pass or graded attempt. A bookmark or draft alone does not count. |

The **Unsolved** filter includes all three statuses below Solved. Topic totals cover published problems in the bank. Signed-in grading statistics include past submissions even if a problem later leaves the bank. The acceptance rate is the number of accepted submissions divided by all graded submissions, including repeated attempts. Compilation errors, wrong answers, runtime errors and timeouts count as attempts. Queued jobs, running jobs and grader failures are excluded.

Each graded submission counts on its submission date in UTC. The calendar shows 26 weeks. The streak includes consecutive active days through today or yesterday, so you have until midnight UTC to continue it. Hover over a day or use the arrow keys on the calendar to see its count. History timestamps use your browser’s time zone.

## Saving and restoring code

- As a guest you keep drafts, bookmarks and status in this browser. Anyone using the same browser profile can access guest work. Older browser passes appear as Practiced because they do not establish a server acceptance.
- [Sign in](accounts.md) to sync drafts, bookmarks and public practice across devices. GitHub and Google identities have separate accounts. Guest data stays separate even when you sign in on the same computer.
- On the dashboard, **Import guest drafts** appears when this browser has eligible drafts. Check the ones you want to copy, then select **Import selected**. The originals stay in the browser. Existing account drafts, blank guest drafts and drafts over 32 KiB are skipped. Guest bookmarks and results remain local.
- Signed-in edits save after a short pause. Wait for **Synced** before closing a tab. On a network error, keep the tab open and retry. Pending edits are held in memory and can be lost on reload, session expiry or a forced sign-out. If two devices edit the same draft, choose which version to keep in the editor. Copy any code you need from the current editor before loading the account version.
- Use **Submission history** to filter by problem and page through older results. Choose **View code** to inspect or copy a solution. **Open in editor** offers a preview. Only **Restore code** replaces your current draft. The original submission remains unchanged.

## Storage and privacy

Flyway migration V4 applies on API startup. PostgreSQL stores one current draft per account and problem. New signed-in submissions retain the exact original source and verdict without automatic expiry. Deleting the account row cascades to progress and submissions. No self-service account deletion is included. Treat the database and backups as private. Avoid including secrets in code.

The worker clears the generated grading program and answer key after completion or expiry. Guest submissions have no saved source field. Guest verdicts are removed by periodic cleanup after one day. Existing signed-in rows from earlier versions can show a verdict with **No code**. Code already cleared by the worker and rows already removed cannot be recovered.

## Private API

The server derives the owner from the authenticated session. Responses are uncached. Anonymous requests return 401. Write requests require the session CSRF token. The editor includes the expected account ID or `guest` in `X-Progress-Owner` on submission to detect a session switch.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/progress` | Account ID, current problem progress, grading counts and UTC activity. |
| `PUT /api/progress/{slug}` | Send `accountId`, `revision` and one or more of `draft`, `bookmarked` and `practiced`. Revision zero creates a row. A stale revision returns 409. Omitting a draft leaves it unchanged. Explicit null clears it. The draft limit is 32 KiB of UTF-8. |
| `GET /api/history` | Up to 20 entries, newest first. Optional `slug` filters by problem. Send `nextCursor` as `before` for the next page. This list contains metadata only. |
| `GET /api/history/{id}` | Metadata and original source when available. Another account’s entry returns 404. |

## Local check

1. As a guest, edit a starter and bookmark a problem. Sign in and check that your dashboard offers a draft import without copying it automatically.
2. Import the draft and open it. Change the code and wait for **Synced**. Open the same account in a second browser and check the draft and bookmarks.
3. Submit a failing starter, then an accepted solution. Expect one solved problem, two graded submissions and a 50% acceptance rate on a fresh account. Verify that **View code** shows each version and that you can cancel a restore.
4. Sign out. Confirm the guest draft remains unchanged and the signed-in history is unavailable.
