package com.quantrounds.submission;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.Map;

import com.quantrounds.submission.SubmissionQueue.Job;
import com.quantrounds.submission.SubmissionQueue.Verdict;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static com.quantrounds.submission.SubmissionQueue.Status.*;
import static java.nio.charset.StandardCharsets.UTF_8;

@Component
public class Judge0Client {
    private static final Logger log = LoggerFactory.getLogger(Judge0Client.class);
    private final String base;
    private final String token;
    private final int language;
    private final boolean deleteFinished;
    private final boolean nativeBenchmarks;
    private final ObjectMapper json;
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();

    Judge0Client(@Value("${JUDGE0_URL:}") String base,
                 @Value("${JUDGE0_AUTH_TOKEN:}") String token,
                 @Value("${JUDGE0_CPP_LANGUAGE_ID:54}") int language,
                 @Value("${JUDGE0_DELETE_FINISHED:false}") boolean deleteFinished,
                 @Value("${JUDGE0_BENCHMARKS_ENABLED:false}") boolean nativeBenchmarks, ObjectMapper json) {
        this.base = base.replaceFirst("/+$", "");
        this.token = token;
        this.language = language;
        this.deleteFinished = deleteFinished;
        this.nativeBenchmarks = nativeBenchmarks;
        this.json = json;
        if (configured()) {
            URI uri = URI.create(this.base);
            if (uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null
                    || uri.getFragment() != null || !List.of("https", "http").contains(uri.getScheme())) {
                throw new IllegalArgumentException("Expected a Judge0 HTTP(S) base URL");
            }
        }
    }

    boolean configured() {
        return !base.isBlank();
    }

    public boolean benchmarksEnabled() {
        return configured() && nativeBenchmarks;
    }

    int workers(int requested) {
        if (requested < 1 || requested > 4) throw new IllegalArgumentException("JUDGE0_WORKERS must be 1 to 4");
        // The Compose WebAssembly service accepts one request at a time.
        return configured() && !"grader".equalsIgnoreCase(URI.create(base).getHost()) ? requested : 1;
    }

    @PreDestroy
    void close() {
        client.shutdownNow();
    }

    Verdict grade(Job job) throws IOException, InterruptedException {
        if (job.benchmarkRequested() && !benchmarksEnabled()) return Verdict.error(GRADER_ERROR);
        // Only send the program and execution limits. Expected answers stay in the API.
        var payload = Map.of(
                "language_id", language,
                "source_code", Base64.getEncoder().encodeToString(job.program().getBytes(UTF_8)),
                "compiler_options", job.benchmarkRequested() ? "-std=c++20 -O2" : "-std=c++20",
                "enable_network", false,
                "cpu_time_limit", 2,
                "wall_time_limit", 3,
                "memory_limit", 131072,
                "max_file_size", 16);
        var request = builder("?base64_encoded=true&wait=false")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(payload)));
        String handle = send(request, 201).path("token").asString("");
        if (!handle.matches("[a-zA-Z0-9_-]{1,100}")) return Verdict.error(GRADER_ERROR);

        long start = System.nanoTime();
        long interval = 250;
        while (System.nanoTime() - start < Duration.ofSeconds(70).toNanos()) {
            Thread.sleep(interval);
            interval = Math.min(1000, interval * 2);
            var result = send(builder("/" + handle + "?base64_encoded=true&fields=status,stdout,time,memory").GET(), 200);
            int status = result.path("status").path("id").asInt(0);
            if (status == 1 || status == 2) continue;
            if (deleteFinished && status >= 3 && status <= 14) deleteResult(handle);
            Verdict verdict = switch (status) {
                case 3 -> compare(job.answers(), result.path("stdout").asString(""), job.benchmarkRequested());
                case 4 -> Verdict.error(WRONG_ANSWER);
                case 5 -> Verdict.error(TIME_LIMIT_EXCEEDED);
                case 6 -> Verdict.error(COMPILATION_ERROR);
                case 7, 8, 9, 10, 11, 12, 14 -> Verdict.error(RUNTIME_ERROR);
                default -> Verdict.error(GRADER_ERROR);
            };
            return measured(verdict, result);
        }
        return Verdict.error(GRADER_ERROR);
    }

    // Judge0 stores the full harness. Our private deployment authorizes deletion
    // with the same internal credential. Cleanup cannot invalidate a received result.
    private void deleteResult(String handle) {
        try {
            var request = builder("/" + handle + "?fields=status&base64_encoded=true")
                    .timeout(Duration.ofSeconds(2)).DELETE();
            if (!token.isBlank()) request.header("X-Auth-User", token);
            var response = client.send(request.build(), BodyHandlers.limiting(BodyHandlers.discarding(), 65536));
            if (response.statusCode() == 200 || response.statusCode() == 204 || response.statusCode() == 404) return;
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        } catch (IOException | RuntimeException ignored) {
            // Omit the URL, body, and exception text, which might contain credentials.
        }
        log.warn("Could not confirm Judge0 submission cleanup");
    }

    // Judge0 serializes CPU seconds as a decimal string. Missing or malformed
    // telemetry must never turn a valid grading result into an outage.
    static Verdict measured(Verdict verdict, JsonNode result) {
        if (verdict.status() == GRADER_ERROR || verdict.status() == COMPILATION_ERROR) return verdict;
        BigDecimal timeMs = null;
        Integer memoryKiB = null;
        String seconds = result.path("time").asString("");
        if (seconds.matches("[0-9]{1,2}(\\.[0-9]{1,6})?")) {
            BigDecimal ms = new BigDecimal(seconds).movePointRight(3);
            if (ms.compareTo(BigDecimal.valueOf(60000)) <= 0) timeMs = ms;
        }
        JsonNode memory = result.path("memory");
        if (memory.isIntegralNumber() && memory.canConvertToInt()) {
            int kib = memory.asInt();
            if (kib >= 0 && kib <= 1048576) memoryKiB = kib;
        }
        return new Verdict(verdict.status(), verdict.passed(), timeMs, memoryKiB, verdict.benchmarkSamples());
    }

    private HttpRequest.Builder builder(String suffix) {
        var builder = HttpRequest.newBuilder(URI.create(base + "/submissions" + suffix))
                .header("Accept", "application/json").timeout(Duration.ofSeconds(6));
        if (!token.isBlank()) builder.header("X-Auth-Token", token);
        return builder;
    }

    private JsonNode send(HttpRequest.Builder request, int expectedStatus) throws IOException, InterruptedException {
        var response = client.send(request.build(), BodyHandlers.limiting(BodyHandlers.ofByteArray(), 65536));
        if (response.statusCode() != expectedStatus) throw new IOException("Grading service unavailable");
        return json.readTree(response.body());
    }

    static Verdict compare(List<String> answers, String encoded) {
        return compare(answers, encoded, false);
    }

    static Verdict compare(List<String> answers, String encoded, boolean benchmark) {
        byte[] output = Base64.getDecoder().decode(encoded.replace("\n", "").replace("\r", ""));
        if (output.length > 16384) return Verdict.error(RUNTIME_ERROR);
        var lines = new String(output, UTF_8).lines().toList();
        int extra = lines.size() - answers.size();
        if (extra != 0 && (!benchmark || extra != BenchmarkResult.TRIAL_COUNT)) return Verdict.error(WRONG_ANSWER);
        int passed = 0;
        for (int i = 0; i < answers.size(); i++) {
            if (answers.get(i).equals(lines.get(i))) passed++;
        }
        if (passed != answers.size()) return new Verdict(WRONG_ANSWER, passed);
        if (!benchmark) return new Verdict(ACCEPTED, passed);
        var samples = lines.subList(answers.size(), lines.size());
        if (BenchmarkResult.parse(samples) == null) return Verdict.error(GRADER_ERROR);
        return new Verdict(ACCEPTED, passed, null, null, String.join("\n", samples));
    }
}
