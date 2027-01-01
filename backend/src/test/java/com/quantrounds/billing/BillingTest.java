package com.quantrounds.billing;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.time.Instant;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import com.quantrounds.account.AccountService;
import com.quantrounds.submission.Judge0Client;
import com.stripe.StripeClient;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import tools.jackson.databind.ObjectMapper;

import static com.quantrounds.security.AccountSessions.signedIn;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doReturn;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "STRIPE_SECRET_KEY=sk_test_fixture", "STRIPE_WEBHOOK_SECRET=whsec_fixture",
        "STRIPE_PRO_PRICE_ID=price_proFixture", "APP_PUBLIC_URL=https://practice.example",
        "GITHUB_CLIENT_ID=", "GOOGLE_CLIENT_ID=",
        "JUDGE0_URL=http://127.0.0.1:1", "JUDGE0_BENCHMARKS_ENABLED=true",
        "SUBMISSIONS_ALLOW_GUESTS=true", "submissions.worker.enabled=false"
})
@AutoConfigureMockMvc
@Import(BillingTest.StripeFixtureConfiguration.class)
class BillingTest {
    private static final String BASE = "/api/billing";
    private static final String CUSTOMER = "cus_fixture";
    private static final String PRICE = "price_proFixture";
    private static final String SESSION = "cs_test_fixture";
    private static final String CHECKOUT_URL = "https://checkout.stripe.com/c/pay/" + SESSION;
    private static final String PORTAL_URL = "https://billing.stripe.com/p/session/test_fixture";

    @Autowired MockMvc mvc;
    @Autowired AccountService accounts;
    @Autowired JdbcClient jdbc;
    @Autowired ObjectMapper json;
    @Autowired StripeFixture stripe;
    @MockitoSpyBean Judge0Client judge;

    private final java.util.List<UUID> accountsCreated = new java.util.ArrayList<>();
    private final java.util.List<UUID> submissionsCreated = new java.util.ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID submission : submissionsCreated) jdbc.sql("DELETE FROM submissions WHERE id=?").param(submission).update();
        for (UUID account : accountsCreated) jdbc.sql("DELETE FROM accounts WHERE id=?").param(account).update();
        stripe.reset();
    }

    private UUID account() {
        UUID id = accounts.signIn("github", UUID.randomUUID().toString(), "Billing learner").id();
        accountsCreated.add(id);
        return id;
    }

    @Test
    void checkoutRequiresTheCurrentAccountAndCsrfAndReusesAnOpenSession() throws Exception {
        UUID account = account();
        var session = signedIn(account);
        mvc.perform(get(BASE)).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.checkoutAvailable").value(true))
                .andExpect(jsonPath("$.pro").value(false)).andExpect(jsonPath("$.price.amount").value(1200))
                .andExpect(jsonPath("$.price.interval").value("month"));
        mvc.perform(post(BASE + "/checkout").session(new MockHttpSession()).with(csrf()))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(BASE + "/checkout").session(session).header("X-Progress-Owner", account))
                .andExpect(status().isForbidden());
        mvc.perform(post(BASE + "/checkout").session(session).with(csrf()).header("X-Progress-Owner", UUID.randomUUID()))
                .andExpect(status().isForbidden());
        assertThat(stripe.checkouts.get()).isZero();

        startCheckout(account, session);
        startCheckout(account, session);
        assertThat(stripe.checkouts.get()).isEqualTo(1);
        assertThat(stripe.checkoutParams.get()).containsEntry("mode", "subscription")
                .containsEntry("customer", CUSTOMER).containsEntry("line_items[0][price]", PRICE)
                .containsEntry("allowed_payment_method_types[0]", "card")
                .containsEntry("client_reference_id", account.toString())
                .containsEntry("success_url", "https://practice.example/pricing?checkout=returned")
                .containsEntry("cancel_url", "https://practice.example/pricing?checkout=cancelled");
        assertThat(stripe.checkoutKey.get()).isEqualTo("qr-checkout-" + account);
        mvc.perform(get(BASE).session(session)).andExpect(jsonPath("$.pro").value(false));
        mvc.perform(post(BASE + "/portal").session(session).with(csrf()).header("X-Progress-Owner", account))
                .andExpect(status().isOk()).andExpect(jsonPath("$.url").value(PORTAL_URL));
        mvc.perform(post(BASE + "/portal").session(signedIn(account())).with(csrf())
                        .header("X-Progress-Owner", accountsCreated.getLast()))
                .andExpect(status().isConflict());
    }

    @Test
    void questionSubscriptionsAndPortalAreAvailableWithoutNativeBenchmarks() throws Exception {
        UUID account = account();
        var session = signedIn(account);
        doReturn(false).when(judge).benchmarksEnabled();
        mvc.perform(get(BASE).session(session)).andExpect(jsonPath("$.checkoutAvailable").value(true))
                .andExpect(jsonPath("$.benchmarksAvailable").value(false));
        startCheckout(account, session);
        mvc.perform(post(BASE + "/portal").session(session).with(csrf()).header("X-Progress-Owner", account))
                .andExpect(status().isOk()).andExpect(jsonPath("$.url").value(PORTAL_URL));
    }

    @Test
    void guestsCanBrowseAndPracticeFreeQuestions() throws Exception {
        var guest = new MockHttpSession();
        mvc.perform(get("/api/problems")).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.slug == 'tightest-spread')].title").isNotEmpty());
        mvc.perform(get("/api/problems/market-data-gap")).andExpect(status().isOk())
                .andExpect(jsonPath("$.cases").isArray());
        mvc.perform(get("/api/problems/tightest-spread")).andExpect(status().is(402))
                .andExpect(content().string(""));
        mvc.perform(get("/api/problems/unknown-question")).andExpect(status().isNotFound());
        mvc.perform(get(BASE + "/access")).andExpect(status().isOk())
                .andExpect(jsonPath("$.proQuestions").value(false));
        grade(guest, "guest", "without-replacement", "30").andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("correct"));
        grade(guest, "guest", "math-clock-race-1", "0.625").andExpect(status().is(402));
        submitProblem(guest, "guest", "tightest-spread").andExpect(status().is(402));
        submitProblem(guest, "guest", "unknown-question").andExpect(status().isNotFound());
    }

    @Test
    void signedEventsReconcileCurrentStripeStateAndOnlyActiveAccountsGetBenchmarks() throws Exception {
        UUID paying = account();
        UUID free = account();
        var session = signedIn(paying);
        startCheckout(paying, session);
        String created = event("customer.subscription.created");

        mvc.perform(post(BASE + "/webhook").contentType("application/json").content(created)
                        .header("Stripe-Signature", "t=1,v1=invalid"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/webhook").contentType("application/json").content(created + " ")
                        .header("Stripe-Signature", signature(created, Instant.now().getEpochSecond())))
                .andExpect(status().isBadRequest());
        assertThat(submit(session, paying)).isFalse();

        stripe.status.set("active");
        stripe.unavailable.set(true);
        webhook(created, 503);
        mvc.perform(get(BASE).session(session)).andExpect(jsonPath("$.pro").value(false));
        stripe.unavailable.set(false);
        webhook(created, 204);
        int reads = stripe.subscriptionReads.get();
        webhook(created, 204);
        assertThat(stripe.subscriptionReads.get()).isEqualTo(reads);
        mvc.perform(get(BASE).session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.pro").value(true));
        assertThat(submit(session, paying)).isTrue();
        mvc.perform(get(BASE + "/access").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.proQuestions").value(true));
        mvc.perform(get("/api/problems/tightest-spread").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.starter").isString());
        var accepted = submitProblem(session, paying.toString(), "tightest-spread").andExpect(status().isAccepted());
        UUID queued = UUID.fromString(json.readTree(accepted.andReturn().getResponse().getContentAsByteArray())
                .path("id").asString());
        submissionsCreated.add(queued);
        jdbc.sql("DELETE FROM submissions WHERE id = ?").param(queued).update();
        grade(session, paying.toString(), "math-clock-race-1", "0.625").andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("correct"));
        var freeSession = signedIn(free);
        mvc.perform(get("/api/problems/tightest-spread").session(freeSession)).andExpect(status().is(402));
        submitProblem(freeSession, free.toString(), "tightest-spread").andExpect(status().is(402));
        grade(freeSession, free.toString(), "math-clock-race-1", "0.625").andExpect(status().is(402));
        assertThat(submit(signedIn(free), free)).isFalse();
        jdbc.sql("UPDATE account_billing SET access_until = CURRENT_TIMESTAMP - interval '1 second' WHERE account_id = ?")
                .param(paying).update();
        mvc.perform(get(BASE).session(session)).andExpect(jsonPath("$.pro").value(false));

        mvc.perform(get("/api/problems/tightest-spread").session(session)).andExpect(status().is(402));
        grade(session, paying.toString(), "math-clock-race-1", "0.625").andExpect(status().is(402));

        stripe.status.set("canceled");
        webhook(event("customer.subscription.deleted"), 204);
        webhook(event("customer.subscription.created"), 204);
        mvc.perform(get(BASE).session(session)).andExpect(jsonPath("$.pro").value(false))
                .andExpect(jsonPath("$.canManage").value(true));
        assertThat(submit(session, paying)).isFalse();
    }

    @Test
    void completeCheckoutCannotRaceTheSubscriptionListIntoStartingAnotherPurchase() throws Exception {
        UUID account = account();
        var session = signedIn(account);
        startCheckout(account, session);
        stripe.checkoutStatus.set("complete");
        stripe.status.set("active");
        stripe.listIsEmpty.set(true);
        mvc.perform(post(BASE + "/checkout").session(session).with(csrf()).header("X-Progress-Owner", account))
                .andExpect(status().isConflict());
        assertThat(stripe.checkouts.get()).isEqualTo(1);
    }

    private void startCheckout(UUID account, MockHttpSession session) throws Exception {
        mvc.perform(post(BASE + "/checkout").session(session).with(csrf()).header("X-Progress-Owner", account))
                .andExpect(status().isOk()).andExpect(jsonPath("$.url").value(CHECKOUT_URL));
    }

    private boolean submit(MockHttpSession session, UUID account) throws Exception {
        var response = submitProblem(session, account.toString(), "order-book-performance")
                .andExpect(status().isAccepted()).andReturn().getResponse();
        UUID job = UUID.fromString(json.readTree(response.getContentAsByteArray()).path("id").asString());
        submissionsCreated.add(job);
        boolean benchmark = jdbc.sql("SELECT benchmark_requested FROM submissions WHERE id = ?")
                .param(job).query(Boolean.class).single();
        jdbc.sql("DELETE FROM submissions WHERE id = ?").param(job).update();
        return benchmark;
    }

    private ResultActions submitProblem(MockHttpSession session, String owner, String slug)
            throws Exception {
        return mvc.perform(post("/api/submissions").session(session).with(csrf()).header("X-Progress-Owner", owner)
                .contentType("application/json")
                .content(json.writeValueAsString(Map.of("slug", slug, "source", "int exercise() { return 0; }"))));
    }

    private ResultActions grade(MockHttpSession session, String owner, String id, String answer)
            throws Exception {
        return mvc.perform(post("/api/trading/grade").session(session).with(csrf()).header("X-Progress-Owner", owner)
                .contentType("application/json")
                .content(json.writeValueAsString(Map.of("id", id, "answer", answer))));
    }

    private void webhook(String body, int expected) throws Exception {
        mvc.perform(post(BASE + "/webhook").contentType("application/json").content(body)
                        .header("Stripe-Signature", signature(body, Instant.now().getEpochSecond())))
                .andExpect(status().is(expected));
    }

    private static String event(String type) {
        return """
                {"id":"evt_%s","object":"event","livemode":false,"type":"%s",
                 "data":{"object":{"customer":"cus_fixture"}}}
                """.formatted(UUID.randomUUID().toString().replace("-", ""), type);
    }

    private static String signature(String body, long time) throws Exception {
        var hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec("whsec_fixture".getBytes(UTF_8), "HmacSHA256"));
        return "t=" + time + ",v1=" + HexFormat.of().formatHex(hmac.doFinal((time + "." + body).getBytes(UTF_8)));
    }

    @TestConfiguration
    static class StripeFixtureConfiguration {
        @Bean(destroyMethod = "close")
        StripeFixture stripeFixture() throws IOException {
            return new StripeFixture();
        }

        @Bean
        @Primary
        StripeBilling fixtureBilling(BillingSettings settings, StripeFixture fixture) {
            var client = StripeClient.builder().setApiKey(settings.key)
                    .setApiBase("http://127.0.0.1:" + fixture.server.getAddress().getPort())
                    .setConnectTimeout(2000).setReadTimeout(3000).setMaxNetworkRetries(0).build();
            return new StripeBilling(settings, client);
        }
    }

    static final class StripeFixture implements AutoCloseable {
        final HttpServer server;
        final AtomicInteger checkouts = new AtomicInteger();
        final AtomicInteger subscriptionReads = new AtomicInteger();
        final AtomicReference<String> status = new AtomicReference<>();
        final AtomicReference<String> checkoutStatus = new AtomicReference<>("open");
        final AtomicReference<String> checkoutKey = new AtomicReference<>();
        final AtomicReference<Map<String, String>> checkoutParams = new AtomicReference<>();
        final AtomicBoolean unavailable = new AtomicBoolean();
        final AtomicBoolean listIsEmpty = new AtomicBoolean();

        StripeFixture() throws IOException {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/v1/", this::respond);
            server.start();
        }

        void reset() {
            status.set(null);
            checkoutStatus.set("open");
            unavailable.set(false);
            listIsEmpty.set(false);
            checkouts.set(0);
            subscriptionReads.set(0);
        }

        private String subscription() {
            return """
                    {"id":"sub_fixture","object":"subscription","customer":"cus_fixture","livemode":false,"status":"%s",
                     "items":{"object":"list","has_more":false,"data":[{"id":"si_fixture","object":"subscription_item",
                     "current_period_end":%d,"price":{"id":"price_proFixture","object":"price"}}]}}
                    """.formatted(status.get(), Instant.now().plusSeconds(3600).getEpochSecond());
        }

        private void respond(HttpExchange request) throws IOException {
            String path = request.getRequestURI().getPath();
            String response;
            int code = 200;
            switch (path) {
                case "/v1/prices/" + PRICE -> response = """
                        {"id":"price_proFixture","object":"price","active":true,"livemode":false,"currency":"usd",
                         "unit_amount":1200,"recurring":{"interval":"month","interval_count":1}}
                        """;
                case "/v1/customers" -> response = "{\"id\":\"cus_fixture\",\"object\":\"customer\",\"livemode\":false}";
                case "/v1/subscriptions" -> {
                    subscriptionReads.incrementAndGet();
                    response = "{\"object\":\"list\",\"url\":\"/v1/subscriptions\",\"has_more\":false,\"data\":["
                            + (status.get() == null || listIsEmpty.get() ? "" : subscription()) + "]}";
                    if (unavailable.get()) {
                        code = 500;
                        response = "{\"error\":{\"type\":\"api_error\",\"message\":\"Unavailable\"}}";
                    }
                }
                case "/v1/subscriptions/sub_fixture" -> response = subscription();
                case "/v1/checkout/sessions", "/v1/checkout/sessions/" + SESSION -> {
                    if ("POST".equals(request.getRequestMethod())) {
                        checkouts.incrementAndGet();
                        checkoutKey.set(request.getRequestHeaders().getFirst("Idempotency-Key"));
                        var fields = new HashMap<String, String>();
                        for (String part : new String(request.getRequestBody().readAllBytes(), UTF_8).split("&")) {
                            String[] pair = part.split("=", 2);
                            if (pair.length == 2) fields.put(URLDecoder.decode(pair[0], UTF_8), URLDecoder.decode(pair[1], UTF_8));
                        }
                        checkoutParams.set(fields);
                    }
                    response = """
                            {"id":"cs_test_fixture","object":"checkout.session","livemode":false,
                             "mode":"subscription","status":"%s","customer":"cus_fixture","subscription":"sub_fixture",
                             "metadata":{"quantrounds_price":"price_proFixture"},"url":"%s"}
                            """.formatted(checkoutStatus.get(), CHECKOUT_URL);
                }
                case "/v1/billing_portal/sessions" -> response = "{\"object\":\"billing_portal.session\",\"url\":\"" + PORTAL_URL + "\"}";
                default -> {
                    code = 404;
                    response = "{\"error\":{\"type\":\"invalid_request_error\",\"message\":\"No such fixture\"}}";
                }
            }
            byte[] data = response.getBytes(UTF_8);
            request.getResponseHeaders().set("Content-Type", "application/json");
            request.sendResponseHeaders(code, data.length);
            try (var stream = request.getResponseBody()) {
                stream.write(data);
            }
        }

        @Override
        public void close() {
            server.stop(0);
        }
    }
}
