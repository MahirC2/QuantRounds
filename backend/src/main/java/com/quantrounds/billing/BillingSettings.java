package com.quantrounds.billing;

import java.net.URI;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
final class BillingSettings {
    final String key;
    final String webhookSecret;
    final String priceId;
    final boolean enabled;
    final boolean liveMode;
    final URI origin;

    BillingSettings(Environment env) {
        key = env.getProperty("STRIPE_SECRET_KEY", "").trim();
        webhookSecret = env.getProperty("STRIPE_WEBHOOK_SECRET", "").trim();
        priceId = env.getProperty("STRIPE_PRO_PRICE_ID", "").trim();
        enabled = !(key.isEmpty() && webhookSecret.isEmpty() && priceId.isEmpty());
        liveMode = key.startsWith("sk_live_") || key.startsWith("rk_live_");
        origin = URI.create(env.getProperty("APP_PUBLIC_URL", "http://127.0.0.1:3000"));
        if (enabled && (!key.matches("(sk|rk)_(test|live)_[A-Za-z0-9_]+")
                || !webhookSecret.matches("whsec_[A-Za-z0-9_]+")
                || !priceId.matches("price_[A-Za-z0-9_]{1,115}"))) {
            throw new IllegalArgumentException("Set the Stripe key, webhook secret and recurring price together");
        }
        if (liveMode && !"https".equals(origin.getScheme())) {
            throw new IllegalArgumentException("Live Stripe billing requires an HTTPS APP_PUBLIC_URL");
        }
    }

    String pricing(String suffix) {
        return origin.resolve("/pricing" + suffix).toString();
    }
}
