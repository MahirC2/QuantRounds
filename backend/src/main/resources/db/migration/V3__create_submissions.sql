CREATE TABLE submissions (
    id uuid PRIMARY KEY,
    slug text NOT NULL REFERENCES problems(slug),
    account_id uuid REFERENCES accounts(id) ON DELETE CASCADE,
    guest_id uuid,
    status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN (
        'QUEUED', 'RUNNING', 'ACCEPTED', 'WRONG_ANSWER', 'COMPILATION_ERROR',
        'RUNTIME_ERROR', 'TIME_LIMIT_EXCEEDED', 'GRADER_ERROR'
    )),
    passed integer NOT NULL DEFAULT 0,
    total integer NOT NULL CHECK (total > 0),
    program text,
    expected text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    started_at timestamptz,
    finished_at timestamptz,
    CHECK (num_nonnulls(account_id, guest_id) = 1),
    CHECK (passed BETWEEN 0 AND total),
    CHECK (
        (status IN ('QUEUED','RUNNING') AND program IS NOT NULL AND expected IS NOT NULL AND finished_at IS NULL)
        OR (status NOT IN ('QUEUED','RUNNING') AND program IS NULL AND expected IS NULL AND finished_at IS NOT NULL)
    )
);

CREATE INDEX submissions_poll ON submissions (created_at) WHERE status = 'QUEUED';
CREATE INDEX submissions_owner ON submissions (COALESCE(account_id, guest_id), created_at);
CREATE INDEX submissions_cleanup ON submissions (finished_at) WHERE finished_at IS NOT NULL;
CREATE UNIQUE INDEX submissions_active_owner ON submissions (COALESCE(account_id, guest_id))
    WHERE status IN ('QUEUED', 'RUNNING');
