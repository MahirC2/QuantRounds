# Managing the problem bank

Open [the bank](http://127.0.0.1:3000/problems) or a [filtered networking list](http://127.0.0.1:3000/problems?topic=Networking&sort=Title). Multiple search terms can match across the title, slug, summary, topic and difficulty. The URL records your search, filters and sort order. Each viewer sees their own [progress](progress.md) and bookmarks. Previous and next follow the selected list. The current challenge stays in the navigation sequence while you solve or unbookmark it.

## Add or change an exercise

1. Copy [Market Data Gap](../frontend/content/problems/market-data-gap.json) into a new file in the same folder. Use a lowercase hyphenated slug for its filename and `slug` property. Assign a unique positive `position`. This sets the default order and the public Development question number. Assign new positions after the highest existing position and keep published numbers fixed.
2. Add a short title, a summary, a topic and a difficulty of `Easy`, `Medium` or `Hard`. Describe the input, output, constraints and tie-breaking rules. Make the first example easy to follow because it also appears in the description.
3. Provide a compilable C++20 starter, a reference implementation, a hint and an explanation with complexity. Keep the function signature stable when editing existing problems. Links, drafts, bookmarks and solved flags use the slug as the key.
4. Set `functionName` to the C++ function identifier. Include at least seven public `cases`. Each `input` is a string containing comma-separated integer arguments or arrays, such as `"[1, 3, 4], 2"`. Use a signed decimal integer string for `expected`. The web app converts brackets to C++ initializer lists for the harness. Include boundary cases, ties and large values where relevant.
5. Add the matching [private case file](grading.md) outside the frontend. Run `npm test` from `frontend/` and `node --test backend/src/test/verify-grading.mjs` from the repository root. Run the [backend checks](../README.md#verify-changes) against a separate test database. Use a clean Maven build when deleting or renaming files so stale resources are removed.
6. From the repository root, run `docker compose up -d --build api web`. New entries are published by default. Check the list and open the new challenge on a fresh page load.

**Everything in these files is public.** Keep grading cases, private solutions and credentials outside this folder. The importer rejects unknown fields. Neither the list nor detail endpoint accepts edits.

The expanded bank uses original practice families with varied inputs and objectives. To edit a generated question, change its family in [scripts/bank](../scripts/bank) and run `python3 -B scripts/bank/build.py` from the repository root with Python 3.10 or later. Commit the resulting catalogs, solutions and grading fixtures together. Preserve the IDs and positions when revising a published family.

## Company sources

Each company badge links from the problem detail page to its supporting source. A **Published example** points to a question the firm publishes in its interview material. A **Candidate report** points to a public account of an interview. A **prep** badge indicates that the exercise practices topics in the firm's guidance. The grading prompts use QuantRounds scenarios and test cases. See [the company tags](../frontend/src/lib/company-tags.ts) for links and the relationship between each source and exercise.

## Publishing in Docker

The API imports the bundle in one transaction on startup. Changed content increments its revision. Rebuilding the same content preserves the revision and the publishing decision. Entries missing from a clean build are retired but retained in PostgreSQL.

To temporarily hide a challenge, open a database session from the repository root.

```sh
docker compose exec postgres psql -U quantrounds -d quantrounds
```

Inspect the current status and update just the target slug.

```sql
SELECT slug, published, bundled, revision FROM problems ORDER BY slug;
UPDATE problems SET published = false WHERE slug = 'rolling-median';
```

Set `published` back to `true` to restore it. The entry must also be present in the current bundle. Reload the bank to verify. An open browser can retain previously downloaded public content.

## Read API

| Spring endpoint | Response |
| --- | --- |
| `GET /api/problems` | Published summaries with position, topic, difficulty and public case count |
| `GET /api/problems/{slug}` | A single challenge with public examples, starter, hint and worked solution. Unknown, hidden and retired slugs return 404. |

Next.js reads these endpoints on the server when `BACKEND_URL` is configured, including in Compose. Filtering runs in the browser on the summaries. A failed API request offers a retry without exposing unpublished entries. A frontend running without `BACKEND_URL` uses the checked-in public files directly and has no database publication controls.
