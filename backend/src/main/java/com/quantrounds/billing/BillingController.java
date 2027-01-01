package com.quantrounds.billing;

import java.io.IOException;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import com.quantrounds.submission.Judge0Client;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.Event;
import com.stripe.net.Webhook;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.CacheControl.noStore;

@RestController
@RequestMapping("/api/billing")
record BillingController(BillingService billing, BillingSettings settings, StripeBilling stripe, Judge0Client judge) {
    private static final int MAX_EVENT = 256 * 1024;
    private static final JsonMapper JSON = new JsonMapper();
    private static final Set<String> EVENTS = Set.of(
            "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
            "customer.subscription.deleted", "customer.subscription.paused", "customer.subscription.resumed",
            "invoice.paid", "invoice.payment_failed");

    record Redirect(String url) {}
    record Access(boolean proQuestions) {}
    record View(boolean enabled, boolean checkoutAvailable, boolean pro, boolean canManage,
                boolean subscriptionExists, boolean benchmarksAvailable, StripeBilling.PlanPrice price) {}

    @GetMapping
    ResponseEntity<View> status(@AuthenticationPrincipal OAuth2User user) {
        var state = billing.state(id(user));
        return ResponseEntity.ok().cacheControl(noStore()).body(new View(state.enabled(), state.enabled(), state.pro(),
                state.canManage(), state.subscriptionExists(), judge.benchmarksEnabled(), stripe.planPrice()));
    }

    @GetMapping("/access")
    ResponseEntity<Access> access(@AuthenticationPrincipal OAuth2User user) {
        return ResponseEntity.ok().cacheControl(noStore()).body(new Access(billing.canAccessPro(id(user))));
    }

    @PostMapping("/checkout")
    ResponseEntity<Redirect> checkout(@AuthenticationPrincipal OAuth2User user, HttpServletRequest request) {
        return start(user, request, false);
    }

    @PostMapping("/portal")
    ResponseEntity<Redirect> portal(@AuthenticationPrincipal OAuth2User user, HttpServletRequest request) {
        return start(user, request, true);
    }

    private ResponseEntity<Redirect> start(OAuth2User user, HttpServletRequest request, boolean portal) {
        if (!settings.enabled) return error(503);
        UUID account = id(user);
        if (account == null) return error(401);
        if (!account.toString().equals(request.getHeader("X-Progress-Owner"))) return error(403);
        try {
            var url = portal ? billing.portal(account) : billing.checkout(account);
            return url.map(value -> ResponseEntity.ok().cacheControl(noStore()).body(new Redirect(value)))
                    .orElseGet(() -> error(409));
        } catch (StripeException | IllegalStateException unavailable) {
            return error(503);
        }
    }

    @PostMapping(path = "/webhook", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Void> webhook(HttpServletRequest request) throws IOException {
        if (!settings.enabled) return error(503);
        String signature = request.getHeader("Stripe-Signature");
        if (signature == null || signature.length() > 4096) return error(400);
        if (request.getContentLengthLong() > MAX_EVENT) return error(413);
        byte[] bytes = request.getInputStream().readNBytes(MAX_EVENT + 1);
        if (bytes.length > MAX_EVENT) return error(413);
        String raw = new String(bytes, UTF_8);
        Event event;
        String customer;
        try {
            event = Webhook.constructEvent(raw, signature, settings.webhookSecret);
            if (event == null || !Objects.equals(settings.liveMode, event.getLivemode()) || event.getType() == null) {
                return error(400);
            }
            if (!EVENTS.contains(event.getType())) return ResponseEntity.noContent().cacheControl(noStore()).build();
            if (event.getId() == null || !event.getId().matches("evt_[A-Za-z0-9_]{1,124}")) return error(400);
            // IDs work across webhook API versions. Plan state is fetched
            // using the SDK's pinned API version after signature verification.
            customer = JSON.readTree(raw).path("data").path("object").path("customer").asString(null);
        } catch (SignatureVerificationException | RuntimeException invalidEvent) {
            return error(400);
        }
        if (StripeBilling.customerId(customer)) {
            try {
                billing.reconcile(customer, event.getId());
            } catch (StripeException | IllegalStateException unavailable) {
                return error(503);
            }
        }
        return ResponseEntity.noContent().cacheControl(noStore()).build();
    }

    private static UUID id(OAuth2User user) {
        return user != null && user.getAttribute("accountId") instanceof UUID account ? account : null;
    }

    private static <T> ResponseEntity<T> error(int code) {
        return ResponseEntity.status(code).cacheControl(noStore()).build();
    }
}
