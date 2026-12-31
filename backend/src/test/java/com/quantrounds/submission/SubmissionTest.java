package com.quantrounds.submission;

import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import com.quantrounds.account.AccountService;
import com.quantrounds.problem.GradingPrograms;
import com.quantrounds.submission.SubmissionQueue.Owner;
import com.quantrounds.submission.SubmissionQueue.Verdict;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static com.quantrounds.security.AccountSessions.signedIn;
import static com.quantrounds.submission.SubmissionQueue.Status.*;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "GITHUB_CLIENT_ID=", "GITHUB_CLIENT_SECRET=", "GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET=",
        "JUDGE0_URL=http://127.0.0.1:1", "JUDGE0_BENCHMARKS_ENABLED=true",
        "SUBMISSIONS_ALLOW_GUESTS=true", "submissions.worker.enabled=false"
})
@AutoConfigureMockMvc
class SubmissionTest {
    private static final String SLUG = "market-data-gap";
    private static final String SOURCE = "long long firstGap(...) { return -1; }";
    private static final String URL = "/api/submissions";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired SubmissionQueue queue;
    @Autowired GradingPrograms programs;
    @Autowired JdbcClient jdbc;
    @Autowired AccountService accounts;
    private final List<UUID> ids = new java.util.ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID id : ids) jdbc.sql("DELETE FROM submissions WHERE id = ?").param(id).update();
    }

    private MockHttpServletRequestBuilder submit(MockHttpSession session, String slug, String code) throws Exception {
        var response = mvc.perform(get("/api/session").session(session)).andReturn().getResponse();
        String csrf = json.readTree(response.getContentAsByteArray()).get("csrfToken").asString();
        return post(URL).session(session).contentType("application/json").header("X-CSRF-TOKEN", csrf)
                .content(json.writeValueAsBytes(Map.of("slug", slug, "source", code)));
    }

    private UUID enqueue(MockHttpSession session) throws Exception {
        var response = mvc.perform(submit(session, SLUG, SOURCE))
                .andExpect(status().isAccepted()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.status").value("QUEUED")).andExpect(jsonPath("$.total").value(12))
                .andReturn().getResponse();
        var data = json.readTree(response.getContentAsByteArray());
        UUID id = UUID.fromString(data.get("id").asString());
        ids.add(id);
        assertThat(data.propertyNames()).containsExactlyInAnyOrder("id", "slug", "status", "passed", "total");
        return id;
    }

    @Test
    void rejectsForgedInvalidAndUnpublishedRequests() throws Exception {
        var guest = new MockHttpSession();
        mvc.perform(post(URL).session(guest).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(submit(guest, "unknown", SOURCE)).andExpect(status().isNotFound());
        mvc.perform(submit(guest, SLUG, "   ")).andExpect(status().isBadRequest());
        mvc.perform(submit(guest, SLUG, "ü".repeat(16385))).andExpect(status().is(413));
        mvc.perform(submit(guest, SLUG, SOURCE).content("{invalid")).andExpect(status().isBadRequest());
        mvc.perform(submit(guest, SLUG, SOURCE).content("""
                {"source":"x","slug":"market-data-gap","expected":"1"}
                """)).andExpect(status().isBadRequest());
    }

    @Test
    void guestReadsOnlyOwnResultsAndOneActiveJobIsAllowed() throws Exception {
        var owner = new MockHttpSession();
        UUID id = enqueue(owner);
        var stranger = new MockHttpSession();
        mvc.perform(get(URL + "/" + id).session(stranger)).andExpect(status().isNotFound());
        mvc.perform(submit(owner, SLUG, SOURCE)).andExpect(status().isTooManyRequests());
        var job = queue.claim().orElseThrow();
        assertThat(job.id()).isEqualTo(id);
        assertThat(job.program()).contains(SOURCE, "firstGap({101, 102, 104})");
        assertThat(job.answers()).hasSize(12);
        mvc.perform(get(URL + "/" + id).session(owner)).andExpect(jsonPath("$.status").value("RUNNING"));
        queue.complete(id, new Verdict(WRONG_ANSWER, 7));
        var response = mvc.perform(get(URL + "/" + id).session(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WRONG_ANSWER")).andExpect(jsonPath("$.passed").value(7))
                .andReturn().getResponse();
        assertThat(json.readTree(response.getContentAsByteArray()).propertyNames())
                .containsExactlyInAnyOrder("id", "slug", "status", "passed", "total");
        assertThat(jdbc.sql("SELECT program IS NULL AND expected IS NULL FROM submissions WHERE id=?")
                .param(id).query(Boolean.class).single()).isTrue();
    }

    @Test
    void accountCanReturnThroughADifferentSession() throws Exception {
        var account = accounts.signIn("github", UUID.randomUUID().toString(), "Coder");
        try {
            var first = signedIn(account.id());
            UUID id = enqueue(first);
            mvc.perform(get(URL + "/" + id).session(signedIn(account.id()))).andExpect(status().isOk());
            mvc.perform(get(URL + "/" + id).session(signedIn(UUID.randomUUID()))).andExpect(status().isNotFound());
            mvc.perform(get(URL + "/" + id).session(new MockHttpSession())).andExpect(status().isNotFound());
        } finally {
            jdbc.sql("DELETE FROM accounts WHERE id = ?").param(account.id()).update();
        }
    }

    @Test
    void submissionOwnerHintPreventsCrossSessionWrites() throws Exception {
        var account = accounts.signIn("google", UUID.randomUUID().toString(), "Coder");
        try {
            var guest = new MockHttpSession();
            var owner = signedIn(account.id());
            mvc.perform(submit(guest, SLUG, SOURCE).header("X-Progress-Owner", account.id()))
                    .andExpect(status().isForbidden());
            mvc.perform(submit(owner, SLUG, SOURCE).header("X-Progress-Owner", "guest"))
                    .andExpect(status().isForbidden());
            mvc.perform(submit(owner, SLUG, SOURCE).header("X-Progress-Owner", UUID.randomUUID()))
                    .andExpect(status().isForbidden());
            mvc.perform(submit(owner, SLUG, SOURCE).header("X-Progress-Owner", account.id()))
                    .andExpect(status().isAccepted());
        } finally {
            jdbc.sql("DELETE FROM accounts WHERE id = ?").param(account.id()).update();
        }
    }

    @Test
    void onlyAccountSourceSurvivesGradingAndGuestExpiry() throws Exception {
        var account = accounts.signIn("github", UUID.randomUUID().toString(), "Coder");
        UUID archived;
        try {
            var owner = signedIn(account.id());
            archived = enqueue(owner);
            var job = queue.claim().orElseThrow();
            assertThat(job.id()).isEqualTo(archived);
            queue.complete(archived, new Verdict(ACCEPTED, 12, new BigDecimal("1.125"), 3064));
            UUID guest = enqueue(new MockHttpSession());
            assertThat(queue.claim().orElseThrow().id()).isEqualTo(guest);
            queue.complete(guest, new Verdict(WRONG_ANSWER, 1));

            assertThat(jdbc.sql("SELECT source IS NULL FROM submissions WHERE id=?")
                    .param(guest).query(Boolean.class).single()).isTrue();
            jdbc.sql("UPDATE submissions SET finished_at = now() - interval '2 days' WHERE id IN (?, ?)")
                    .params(archived, guest).update();
            queue.expire();
            assertThat(jdbc.sql("SELECT count(*) FROM submissions WHERE id=?").param(guest)
                    .query(Integer.class).single()).isZero();
            assertThat(jdbc.sql("SELECT program IS NULL AND expected IS NULL FROM submissions WHERE id=?")
                    .param(archived).query(Boolean.class).single()).isTrue();
            mvc.perform(get("/api/history").session(signedIn(account.id())))
                    .andExpect(jsonPath("$.items[0].timeMs").value(1.125))
                    .andExpect(jsonPath("$.items[0].memoryKiB").value(3064))
                    .andExpect(jsonPath("$.items[0].source").doesNotExist());
            mvc.perform(get("/api/history/" + archived).session(signedIn(account.id())))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.timeMs").value(1.125)).andExpect(jsonPath("$.memoryKiB").value(3064))
                    .andExpect(jsonPath("$.source").value(SOURCE)).andExpect(jsonPath("$.hasSource").value(true))
                    .andExpect(jsonPath("$.program").doesNotExist()).andExpect(jsonPath("$.expected").doesNotExist());
            mvc.perform(get("/api/history/" + archived).session(signedIn(UUID.randomUUID())))
                    .andExpect(status().isNotFound());
        } finally {
            jdbc.sql("DELETE FROM accounts WHERE id = ?").param(account.id()).update();
        }
        assertThat(jdbc.sql("SELECT count(*) FROM submissions WHERE id = ?")
                .param(archived).query(Integer.class).single()).isZero();
    }

    @Test
    void concurrentClaimsAndAbandonedWorkAreHandledOnce() throws Exception {
        var owner = new Owner(null, UUID.randomUUID());
        var entry = queue.offer(owner, SLUG, SOURCE, programs.create(SLUG, SOURCE).orElseThrow()).orElseThrow();
        ids.add(entry.id());
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var a = pool.submit(queue::claim);
            var b = pool.submit(queue::claim);
            assertThat(List.of(a.get(), b.get())).filteredOn(java.util.Optional::isPresent).hasSize(1);
        }
        jdbc.sql("UPDATE submissions SET started_at = now() - interval '2 minutes' WHERE id = ?")
                .param(entry.id()).update();
        queue.expire();
        queue.complete(entry.id(), new Verdict(ACCEPTED, entry.total()));
        assertThat(queue.find(entry.id(), owner).orElseThrow().status()).isEqualTo(GRADER_ERROR);
    }

    @Test
    void workerUsesJudge0ProtocolAndKeepsAnswersOnTheServer() throws Exception {
        var session = new MockHttpSession();
        UUID id = enqueue(session);
        var program = programs.create(SLUG, SOURCE).orElseThrow();
        var posted = new AtomicReference<JsonNode>();
        var auth = new AtomicReference<String>();
        var query = new AtomicReference<String>();
        var deleted = new AtomicReference<String>();
        var authz = new AtomicReference<String>();
        var deleteAuth = new AtomicReference<String>();
        var polls = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/submissions", exchange -> {
            boolean create = exchange.getRequestMethod().equals("POST");
            Object body;
            if (create) {
                posted.set(json.readTree(exchange.getRequestBody()));
                auth.set(exchange.getRequestHeaders().getFirst("X-Auth-Token"));
                authz.set(exchange.getRequestHeaders().getFirst("X-Auth-User"));
                body = Map.of("token", "test-token");
            } else if (exchange.getRequestMethod().equals("DELETE")) {
                deleted.set(exchange.getRequestURI().toString());
                deleteAuth.set(exchange.getRequestHeaders().getFirst("X-Auth-Token") + " "
                        + exchange.getRequestHeaders().getFirst("X-Auth-User"));
                // A cleanup failure must preserve the verdict and never resubmit the job.
                exchange.sendResponseHeaders(503, -1);
                exchange.close();
                return;
            } else if (!exchange.getRequestURI().getPath().equals("/submissions/test-token")) {
                body = Map.of("status", Map.of("id", 13));
            } else if (polls.incrementAndGet() == 1) {
                body = Map.of("status", Map.of("id", 2));
            } else {
                query.set(exchange.getRequestURI().getQuery());
                body = Map.of("status", Map.of("id", 3), "stdout", encode(String.join("\n", program.answers()) + "\n"),
                        "time", "0.003125", "memory", 4560, "stderr", "private diagnostic");
            }
            byte[] bytes = json.writeValueAsBytes(body);
            exchange.sendResponseHeaders(create ? 201 : 200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        var judge = new Judge0Client("http://127.0.0.1:" + server.getAddress().getPort(), "test-only", 54, true, false, json);
        try {
            new SubmissionWorker(queue, judge, 1).process();
            assertThat(auth.get()).isEqualTo("test-only");
            assertThat(authz.get()).isNull();
            assertThat(deleted.get()).isEqualTo("/submissions/test-token?fields=status&base64_encoded=true");
            assertThat(deleteAuth.get()).isEqualTo("test-only test-only");
            assertThat(posted.get().has("expected_output")).isFalse();
            assertThat(posted.get().get("enable_network").asBoolean()).isFalse();
            assertThat(posted.get().get("compiler_options").asString()).isEqualTo("-std=c++20");
            assertThat(posted.get().get("source_code").asString()).isEqualTo(encode(program.source()));
            assertThat(polls.get()).isEqualTo(2);
            assertThat(query.get()).isEqualTo("base64_encoded=true&fields=status,stdout,time,memory");
            mvc.perform(get(URL + "/" + id).session(session)).andExpect(jsonPath("$.status").value("ACCEPTED"))
                    .andExpect(jsonPath("$.finishedAt").isString())
                    .andExpect(jsonPath("$.passed").value(12)).andExpect(jsonPath("$.timeMs").value(3.125))
                    .andExpect(jsonPath("$.memoryKiB").value(4560)).andExpect(jsonPath("$.stderr").doesNotExist())
                    .andExpect(jsonPath("$.stdout").doesNotExist()).andExpect(jsonPath("$.token").doesNotExist());
        } finally {
            judge.close();
            server.stop(0);
        }
    }

    @Test
    void nativeBenchmarkPersistsOnlyVerifiedPairedSamples() throws Exception {
        String slug = "order-book-performance";
        String source = "// submitted source";
        var standard = programs.create(slug, source).orElseThrow();
        assertThat(standard.benchmarkRequested()).isFalse();
        assertThat(standard.answers()).hasSize(12);
        assertThat(standard.source()).doesNotContain("qr_book_v1");
        assertThat(programs.create(SLUG, SOURCE, true).orElseThrow().benchmarkRequested()).isFalse();

        var program = programs.create(slug, source, true).orElseThrow();
        assertThat(program.benchmarkRequested()).isTrue();
        assertThat(program.answers()).hasSize(13).endsWith("QR_ORDER_BOOK_V1_OK");
        assertThat(program.source()).contains("baselineDepth", "qr_book_v1::run<OrderBook>(casesPassed)");
        var account = signedIn(UUID.randomUUID());
        var session = new MockHttpSession();
        var response = mvc.perform(submit(session, slug, source)).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.total").value(13)).andExpect(jsonPath("$.benchmark").doesNotExist())
                .andReturn().getResponse();
        UUID id = UUID.fromString(json.readTree(response.getContentAsByteArray()).path("id").asString());
        ids.add(id);

        String checks = String.join("\n", program.answers());
        String rows = "4500000 410 9800000 105\n4600000 400 1600000000 100\n4400000 420 9700000 110";
        assertThat(Judge0Client.compare(program.answers(), encode(checks), true).status()).isEqualTo(GRADER_ERROR);
        assertThat(Judge0Client.compare(program.answers(), encode(checks + "\n" + rows.replace("410", "-1")), true).status())
                .isEqualTo(GRADER_ERROR);
        var mismatch = Judge0Client.compare(program.answers(), encode(checks.replace("_OK", "_MISMATCH")), true);
        assertThat(mismatch).isEqualTo(new Verdict(WRONG_ANSWER, 12));

        var posted = new AtomicReference<JsonNode>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/submissions", exchange -> {
            boolean create = exchange.getRequestMethod().equals("POST");
            if (create) posted.set(json.readTree(exchange.getRequestBody()));
            byte[] bytes = json.writeValueAsBytes(create ? Map.of("token", "benchmark-token")
                    : Map.of("status", Map.of("id", 3), "stdout", encode(checks + "\n" + rows), "time", "0.4", "memory", 6250));
            exchange.sendResponseHeaders(create ? 201 : 200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        var judge = new Judge0Client("http://127.0.0.1:" + server.getAddress().getPort(), "", 1054, false, true, json);
        try {
            new SubmissionWorker(queue, judge, 1).process();
            assertThat(posted.get().path("compiler_options").asString()).isEqualTo("-std=c++20 -O2");
            assertThat(posted.get().path("enable_network").asBoolean()).isFalse();
            assertThat(posted.get().path("source_code").asString()).isEqualTo(encode(program.source()));
            mvc.perform(get(URL + "/" + id).session(session)).andExpect(jsonPath("$.status").value("ACCEPTED"))
                    .andExpect(jsonPath("$.passed").value(13)).andExpect(jsonPath("$.total").value(13))
                    .andExpect(jsonPath("$.benchmark.workload").value("order-book-v1"))
                    .andExpect(jsonPath("$.benchmark.baseline.length()").value(3))
                    .andExpect(jsonPath("$.benchmark.baseline[1].updatesPerSecond").value(4_600_000))
                    .andExpect(jsonPath("$.benchmark.candidate[1].updatesPerSecond").value(1_600_000_000))
                    .andExpect(jsonPath("$.benchmark.candidate[1].p99Ns").value(100))
                    .andExpect(jsonPath("$.benchmarkSamples").doesNotExist()).andExpect(jsonPath("$.stdout").doesNotExist());
            mvc.perform(get(URL + "/" + id).session(account)).andExpect(status().isNotFound());
        } finally {
            judge.close();
            server.stop(0);
        }
    }

    @Test
    void measurementsAreOptionalBoundedAndIndependentOfCorrectness() throws Exception {
        var verdict = new Verdict(WRONG_ANSWER, 4);
        for (String invalid : List.of("{}", "{\"time\":null,\"memory\":null}",
                "{\"time\":\"not a measurement\",\"memory\":-1}",
                "{\"time\":\"-0.003\",\"memory\":32.5}",
                "{\"time\":\"60.001\",\"memory\":1048577}",
                "{\"time\":\"1e99999\",\"memory\":4294967296}")) {
            assertThat(Judge0Client.measured(verdict, json.readTree(invalid))).isEqualTo(verdict);
        }
        var result = json.readTree("{\"time\":0.001,\"memory\":2088}");
        assertThat(Judge0Client.measured(verdict, result)).isEqualTo(new Verdict(WRONG_ANSWER, 4, BigDecimal.ONE, 2088));
        assertThat(Judge0Client.measured(Verdict.error(TIME_LIMIT_EXCEEDED), result).timeMs())
                .isEqualByComparingTo(BigDecimal.ONE);
        assertThat(Judge0Client.measured(Verdict.error(GRADER_ERROR), result)).isEqualTo(Verdict.error(GRADER_ERROR));
        assertThat(Judge0Client.measured(Verdict.error(COMPILATION_ERROR), result))
                .isEqualTo(Verdict.error(COMPILATION_ERROR));
        assertThat(Judge0Client.measured(verdict, json.readTree("{\"time\":\"0.000\"}")))
                .isEqualTo(new Verdict(WRONG_ANSWER, 4, BigDecimal.ZERO, null));
        assertThat(Judge0Client.measured(verdict, json.readTree("{\"memory\":0}")))
                .isEqualTo(new Verdict(WRONG_ANSWER, 4, null, 0));
    }

    @Test
    void bundledWasmGraderAlwaysUsesOneSlotAndWorkerCountIsBounded() {
        var bundled = new Judge0Client("http://grader:2358/", "", 54, false, false, json);
        try {
            assertThat(bundled.workers(4)).isEqualTo(1);
            assertThatIllegalArgumentException().isThrownBy(() -> bundled.workers(0));
            assertThatIllegalArgumentException().isThrownBy(() -> bundled.workers(5));
        } finally {
            bundled.close();
        }
    }

    @Test
    void concurrentWorkersClaimOnlyAsManySubmissionsAsThereAreSlots() throws Exception {
        for (int i = 0; i < 3; i++) enqueue(new MockHttpSession());
        var program = programs.create(SLUG, SOURCE).orElseThrow();
        var bothRunning = new CountDownLatch(2);
        var release = new CountDownLatch(1);
        var posts = new AtomicInteger();
        var deletes = new AtomicInteger();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/submissions", exchange -> {
            boolean create = exchange.getRequestMethod().equals("POST");
            if (exchange.getRequestMethod().equals("DELETE")) deletes.incrementAndGet();
            if (create) {
                exchange.getRequestBody().readAllBytes();
                posts.incrementAndGet();
                bothRunning.countDown();
                try {
                    release.await(5, TimeUnit.SECONDS);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] bytes = json.writeValueAsBytes(create ? Map.of("token", UUID.randomUUID().toString())
                    : Map.of("status", Map.of("id", 3), "stdout", encode(String.join("\n", program.answers()))));
            exchange.sendResponseHeaders(create ? 201 : 200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        var judge = new Judge0Client("http://127.0.0.1:" + server.getAddress().getPort(), "", 54, false, false, json);
        var worker = new SubmissionWorker(queue, judge, 2);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            server.setExecutor(executor);
            server.start();
            worker.start();
            try {
                assertThat(bothRunning.await(4, TimeUnit.SECONDS)).isTrue();
                assertThat(currentStatuses()).containsExactlyInAnyOrder("RUNNING", "RUNNING", "QUEUED");
                release.countDown();
                await().atMost(8, TimeUnit.SECONDS).untilAsserted(() ->
                        assertThat(currentStatuses()).containsOnly("ACCEPTED").hasSize(3));
                assertThat(posts.get()).isEqualTo(3);
                assertThat(deletes.get()).isZero();
            } finally {
                release.countDown();
                worker.stop();
                server.stop(0);
                judge.close();
            }
        }
    }

    private List<String> currentStatuses() {
        return jdbc.sql("SELECT status FROM submissions WHERE id IN (:ids)")
                .param("ids", ids).query(String.class).list();
    }

    private static String encode(String value) {
        return Base64.getEncoder().encodeToString(value.getBytes(UTF_8));
    }

    @Test
    void outputComparisonHandlesWrongExtraMissingAndOversizedLines() {
        var answers = List.of("1", "-2");
        assertThat(Judge0Client.compare(answers, encode("1\r\n9\r\n"))).isEqualTo(new Verdict(WRONG_ANSWER, 1));
        assertThat(Judge0Client.compare(answers, encode("1\n-2\n9"))).isEqualTo(new Verdict(WRONG_ANSWER, 0));
        assertThat(Judge0Client.compare(answers, "")).isEqualTo(new Verdict(WRONG_ANSWER, 0));
        assertThat(Judge0Client.compare(answers, encode("x".repeat(16385))).status()).isEqualTo(RUNTIME_ERROR);
    }
}
