package com.quantrounds.billing;

import java.net.URI;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.param.CustomerCreateParams;
import com.stripe.param.SubscriptionListParams;
import com.stripe.param.checkout.SessionCreateParams;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
class StripeBilling {
    private static final Set<String> TERMINAL = Set.of("canceled", "incomplete_expired");
    private static final Set<String> ENTITLED = Set.of("active", "trialing");
    private final BillingSettings settings;
    private final StripeClient api;
    private PlanPrice currentPrice;
    private Instant nextPriceCheck = Instant.EPOCH;

    @Autowired
    StripeBilling(BillingSettings settings) {
        this(settings, settings.enabled ? StripeClient.builder().setApiKey(settings.key)
                .setConnectTimeout(3000).setReadTimeout(6000).setMaxNetworkRetries(0).build() : null);
    }

    StripeBilling(BillingSettings settings, StripeClient api) {
        this.settings = settings;
        this.api = api;
    }

    record Subscription(boolean exists, OffsetDateTime accessUntil) {}
    record Checkout(String id, String customer, String status, String subscription, String price, String url) {}
    record PlanPrice(long amount, String currency, String interval, long intervalCount) {}

    synchronized PlanPrice planPrice() {
        if (!settings.enabled) return null;
        if (Instant.now().isBefore(nextPriceCheck)) return currentPrice;
        currentPrice = null;
        nextPriceCheck = Instant.now().plusSeconds(20);
        try {
            var price = api.v1().prices().retrieve(settings.priceId);
            var recurring = price.getRecurring();
            if (Boolean.TRUE.equals(price.getActive()) && Objects.equals(price.getLivemode(), settings.liveMode)
                    && price.getUnitAmount() != null && price.getUnitAmount() > 0 && recurring != null
                    && recurring.getIntervalCount() != null && recurring.getInterval() != null) {
                currentPrice = new PlanPrice(price.getUnitAmount(), price.getCurrency(), recurring.getInterval(), recurring.getIntervalCount());
                nextPriceCheck = Instant.now().plusSeconds(300);
            }
        } catch (StripeException unavailable) {
            // Checkout still displays the authoritative price before payment.
        }
        return currentPrice;
    }

    String createCustomer(UUID account) throws StripeException {
        var params = CustomerCreateParams.builder().putMetadata("quantrounds_account", account.toString()).build();
        var customer = api.v1().customers().create(params, key("qr-customer-" + account));
        if (!Objects.equals(customer.getLivemode(), settings.liveMode) || !customerId(customer.getId())) {
            throw new IllegalStateException("Unexpected Stripe customer");
        }
        return customer.getId();
    }

    Checkout checkout(String id) throws StripeException {
        return view(api.v1().checkout().sessions().retrieve(id));
    }

    Checkout createCheckout(UUID account, String customer, String previous) throws StripeException {
        var line = SessionCreateParams.LineItem.builder().setPrice(settings.priceId).setQuantity(1L).build();
        var params = SessionCreateParams.builder().setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .setCustomer(customer).setClientReferenceId(account.toString()).addLineItem(line)
                .addAllowedPaymentMethodType(SessionCreateParams.AllowedPaymentMethodType.CARD)
                .putMetadata("quantrounds_price", settings.priceId)
                .setSuccessUrl(settings.pricing("?checkout=returned"))
                .setCancelUrl(settings.pricing("?checkout=cancelled")).build();
        // Retrying a failed response derives the same key from the last stored session.
        String attempt = previous == null ? account.toString() : previous;
        return view(api.v1().checkout().sessions().create(params, key("qr-checkout-" + attempt)));
    }

    String portal(String customer) throws StripeException {
        var params = com.stripe.param.billingportal.SessionCreateParams.builder()
                .setCustomer(customer).setReturnUrl(settings.pricing("")).build();
        return trustedUrl(api.v1().billingPortal().sessions().create(params).getUrl(), "billing.stripe.com");
    }

    Subscription subscription(String customer) throws StripeException {
        var params = SubscriptionListParams.builder().setCustomer(customer)
                .setStatus(SubscriptionListParams.Status.ALL).setLimit(100L).build();
        boolean exists = false;
        long lastEnd = 0;
        for (var subscription : api.v1().subscriptions().list(params).autoPagingIterable()) {
            validateSubscription(subscription, customer);
            if (!TERMINAL.contains(subscription.getStatus())) exists = true;
            if (!ENTITLED.contains(subscription.getStatus()) || subscription.getItems() == null || subscription.getPauseCollection() != null) continue;
            for (var item : subscription.getItems().autoPagingIterable()) {
                if (item.getPrice() != null && settings.priceId.equals(item.getPrice().getId()) && item.getCurrentPeriodEnd() != null) {
                    lastEnd = Math.max(lastEnd, item.getCurrentPeriodEnd());
                }
            }
        }
        return new Subscription(exists, lastEnd > 0 ? Instant.ofEpochSecond(lastEnd).atOffset(ZoneOffset.UTC) : null);
    }

    boolean checkoutEnded(String subscriptionId, String customer) throws StripeException {
        if (subscriptionId == null || !subscriptionId.matches("sub_[A-Za-z0-9_]+")) return false;
        var subscription = api.v1().subscriptions().retrieve(subscriptionId);
        validateSubscription(subscription, customer);
        return TERMINAL.contains(subscription.getStatus());
    }

    private void validateSubscription(com.stripe.model.Subscription subscription, String customer) {
        if (!Objects.equals(subscription.getLivemode(), settings.liveMode)
                || !customer.equals(subscription.getCustomer()) || subscription.getStatus() == null) {
            throw new IllegalStateException("Unexpected Stripe subscription");
        }
    }

    private Checkout view(Session session) {
        if (!Objects.equals(session.getLivemode(), settings.liveMode) || !"subscription".equals(session.getMode())
                || !customerId(session.getCustomer()) || session.getId() == null
                || !session.getId().matches("cs_[A-Za-z0-9_]{1,189}")) {
            throw new IllegalStateException("Unexpected Stripe Checkout Session");
        }
        var price = session.getMetadata() == null ? null : session.getMetadata().get("quantrounds_price");
        var url = "open".equals(session.getStatus()) ? trustedUrl(session.getUrl(), "checkout.stripe.com") : null;
        return new Checkout(session.getId(), session.getCustomer(), session.getStatus(), session.getSubscription(), price, url);
    }

    static boolean customerId(String id) {
        return id != null && id.matches("cus_[A-Za-z0-9_]{1,124}");
    }

    private static RequestOptions key(String key) {
        return RequestOptions.builder().setIdempotencyKey(key).build();
    }

    private static String trustedUrl(String url, String host) {
        if (url == null) throw new IllegalStateException("Missing Stripe URL");
        URI uri = URI.create(url);
        if (!"https".equals(uri.getScheme()) || !host.equals(uri.getHost()) || uri.getUserInfo() != null || uri.getPort() != -1) {
            throw new IllegalStateException("Invalid Stripe URL");
        }
        return url;
    }
}
