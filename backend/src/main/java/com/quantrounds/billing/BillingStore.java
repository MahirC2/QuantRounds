package com.quantrounds.billing;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
record BillingStore(JdbcClient jdbc, BillingSettings settings) {
    private static final String COLUMNS = """
            account_id, stripe_customer_id, checkout_session_id, subscription_exists, access_until, access_price_id
            """;

    record Account(UUID accountId, String stripeCustomerId, String checkoutSessionId,
                   boolean subscriptionExists, OffsetDateTime accessUntil, String accessPriceId) {}

    Optional<Account> find(UUID account) {
        return byAccount(account, false);
    }

    Account prepare(UUID account) {
        jdbc.sql("INSERT INTO account_billing(account_id, live_mode) VALUES (?, ?) ON CONFLICT DO NOTHING")
                .params(account, settings.liveMode).update();
        return byAccount(account, true).orElseThrow();
    }

    Optional<Account> lockByCustomer(String customer) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM account_billing WHERE stripe_customer_id = ? AND live_mode = ? FOR UPDATE")
                .params(customer, settings.liveMode).query(Account.class).optional();
    }

    private Optional<Account> byAccount(UUID account, boolean lock) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM account_billing WHERE account_id = ? AND live_mode = ?" + (lock ? " FOR UPDATE" : ""))
                .params(account, settings.liveMode).query(Account.class).optional();
    }

    void setCustomer(UUID account, String customer) {
        jdbc.sql("UPDATE account_billing SET stripe_customer_id = ? WHERE account_id = ? AND live_mode = ?")
                .params(customer, account, settings.liveMode).update();
    }

    void setCheckout(UUID account, String session) {
        jdbc.sql("UPDATE account_billing SET checkout_session_id = ? WHERE account_id = ? AND live_mode = ?")
                .params(session, account, settings.liveMode).update();
    }

    void setSubscription(UUID account, StripeBilling.Subscription state) {
        jdbc.sql("""
                UPDATE account_billing SET subscription_exists = ?, access_until = ?, access_price_id = ?
                WHERE account_id = ? AND live_mode = ?
                """)
                .param(1, state.exists()).param(2, state.accessUntil())
                .param(3, state.accessUntil() == null ? null : settings.priceId)
                .param(4, account).param(5, settings.liveMode).update();
    }

    boolean rememberEvent(String eventId) {
        return jdbc.sql("INSERT INTO billing_webhook_events(event_id) VALUES (?) ON CONFLICT DO NOTHING")
                .param(eventId).update() == 1;
    }
}
