CREATE TABLE trading_progress (
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    id text NOT NULL,
    first_correct_at timestamptz,
    PRIMARY KEY (account_id, id)
);
