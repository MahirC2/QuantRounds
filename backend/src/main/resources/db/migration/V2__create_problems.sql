-- Only public practice material belongs here. Grading data must live separately.
CREATE TABLE problems (
    slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    content jsonb NOT NULL CHECK (content ->> 'slug' IS NOT DISTINCT FROM slug),
    revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    published boolean NOT NULL DEFAULT true,
    bundled boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
