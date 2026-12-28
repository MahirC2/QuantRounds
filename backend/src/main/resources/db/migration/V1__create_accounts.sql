CREATE TABLE accounts (
    id uuid PRIMARY KEY,
    display_name varchar(128) NOT NULL CHECK (btrim(display_name) <> ''),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE account_identities (
    provider varchar(16) NOT NULL CHECK (provider IN ('github', 'google')),
    subject varchar(255) NOT NULL CHECK (btrim(subject) <> ''),
    account_id uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (provider, subject),
    UNIQUE (account_id, provider)
);
