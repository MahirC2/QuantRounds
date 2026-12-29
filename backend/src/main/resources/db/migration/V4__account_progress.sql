-- Legacy submissions have no recoverable source. Never copy the generated
-- grading program or its private calls into the account history.
ALTER TABLE submissions ADD COLUMN source text CHECK (
    source IS NULL OR (account_id IS NOT NULL AND octet_length(source) <= 32768)
);

CREATE INDEX submissions_history ON submissions (account_id, created_at DESC, id DESC)
    WHERE account_id IS NOT NULL;
CREATE INDEX submissions_problem_history ON submissions (account_id, slug, created_at DESC, id DESC)
    WHERE account_id IS NOT NULL;
DROP INDEX submissions_cleanup;
CREATE INDEX submissions_cleanup ON submissions (finished_at)
    WHERE guest_id IS NOT NULL AND finished_at IS NOT NULL;

CREATE TABLE problem_progress (
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    slug text NOT NULL REFERENCES problems(slug),
    draft text CHECK (octet_length(draft) <= 32768),
    bookmarked boolean NOT NULL DEFAULT false,
    practiced boolean NOT NULL DEFAULT false,
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id, slug)
);
