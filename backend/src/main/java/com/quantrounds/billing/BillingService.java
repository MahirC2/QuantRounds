package com.quantrounds.billing;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

import com.stripe.exception.StripeException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BillingService {
    private final BillingSettings settings;
    private final BillingStore store;
    private final StripeBilling stripe;

    BillingService(BillingSettings settings, BillingStore store, StripeBilling stripe) {
        this.settings = settings;
        this.store = store;
        this.stripe = stripe;
    }

    record State(boolean enabled, boolean pro, boolean canManage, boolean subscriptionExists) {}

    State state(UUID accountId) {
        if (!settings.enabled || accountId == null) return new State(settings.enabled, false, false, false);
        return store.find(accountId).map(account -> new State(true, hasAccess(account),
                account.stripeCustomerId() != null, account.subscriptionExists()))
                .orElseGet(() -> new State(true, false, false, false));
    }

    public boolean canAccessPro(UUID accountId) {
        return !settings.enabled || state(accountId).pro();
    }

    private boolean hasAccess(BillingStore.Account account) {
        return settings.priceId.equals(account.accessPriceId())
                && account.accessUntil() != null && account.accessUntil().isAfter(OffsetDateTime.now());
    }

    @Transactional(rollbackFor = StripeException.class)
    public Optional<String> checkout(UUID accountId) throws StripeException {
        // Serialize actions for this account, including webhook reconciliation.
        var account = store.prepare(accountId);
        String customer = account.stripeCustomerId();
        if (customer == null) {
            customer = stripe.createCustomer(accountId);
            store.setCustomer(accountId, customer);
        }
        var current = stripe.subscription(customer);
        store.setSubscription(accountId, current);
        if (current.exists()) return Optional.empty();

        var previous = account.checkoutSessionId();
        if (previous != null) {
            var open = stripe.checkout(previous);
            if (!customer.equals(open.customer())) throw new IllegalStateException("Checkout customer mismatch");
            if ("open".equals(open.status())) {
                if (!settings.priceId.equals(open.price())) throw new IllegalStateException("Checkout price changed");
                return Optional.of(open.url());
            }
            if ("complete".equals(open.status())) {
                // Completion can race the earlier list call. Confirm the old
                // session's subscription ended before opening another session.
                if (!stripe.checkoutEnded(open.subscription(), customer)) return Optional.empty();
            } else if (!"expired".equals(open.status())) {
                throw new IllegalStateException("Unexpected Checkout status");
            }
        }
        var started = stripe.createCheckout(accountId, customer, previous);
        if (!customer.equals(started.customer()) || !settings.priceId.equals(started.price()) || started.url() == null) {
            throw new IllegalStateException("Unexpected Checkout session");
        }
        store.setCheckout(accountId, started.id());
        return Optional.of(started.url());
    }

    Optional<String> portal(UUID accountId) throws StripeException {
        String customer = store.find(accountId).map(BillingStore.Account::stripeCustomerId).orElse(null);
        return customer == null ? Optional.empty() : Optional.of(stripe.portal(customer));
    }

    @Transactional(rollbackFor = StripeException.class)
    public void reconcile(String customer, String eventId) throws StripeException {
        var account = store.lockByCustomer(customer);
        if (account.isEmpty() || !store.rememberEvent(eventId)) return;
        // Retrieve current subscription state under the same lock. Older events
        // arriving late cannot restore an entitlement that Stripe has removed.
        store.setSubscription(account.get().accountId(), stripe.subscription(customer));
    }
}
