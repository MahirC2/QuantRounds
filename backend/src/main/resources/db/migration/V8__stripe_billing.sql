CREATE TABLE account_billing (
    account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    live_mode boolean NOT NULL,
    stripe_customer_id varchar(128) UNIQUE,
    checkout_session_id varchar(192),
    subscription_exists boolean NOT NULL DEFAULT false,
    access_until timestamptz,
    access_price_id varchar(128),
    PRIMARY KEY (account_id, live_mode),
    CHECK ((access_until IS NULL) = (access_price_id IS NULL))
);

CREATE TABLE billing_webhook_events (
    event_id varchar(128) PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
