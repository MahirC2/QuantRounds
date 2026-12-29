package com.quantrounds.submission;

import java.io.IOException;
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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import static com.quantrounds.submission.SubmissionQueue.Status.*;
import static java.nio.charset.StandardCharsets.UTF_8;

@Component
class Judge0Client {
    private final String base;
    private final String token;
    private final int language;
    private final ObjectMapper json;
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();

    Judge0Client(@Value("${JUDGE0_URL:}") String base,
                 @Value("${JUDGE0_AUTH_TOKEN:}") String token,
                 @Value("${JUDGE0_CPP_LANGUAGE_ID:54}") int language, ObjectMapper json) {
        this.base = base.replaceFirst("/+$", "");
        this.token = token;
        this.language = language;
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

    @PreDestroy
    void close() {
        client.shutdownNow();
    }

    Verdict grade(Job job) throws IOException, InterruptedException {
        // Only send the program and execution limits. Expected answers stay in the API.
        var payload = Map.of(
                "language_id", language,
                "source_code", Base64.getEncoder().encodeToString(job.program().getBytes(UTF_8)),
                "compiler_options", "-std=c++20",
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
            var result = send(builder("/" + handle + "?base64_encoded=true&fields=status,stdout").GET(), 200);
            int status = result.path("status").path("id").asInt(0);
            if (status == 1 || status == 2) continue;
            return switch (status) {
                case 3 -> compare(job.answers(), result.path("stdout").asString(""));
                case 4 -> Verdict.error(WRONG_ANSWER);
                case 5 -> Verdict.error(TIME_LIMIT_EXCEEDED);
                case 6 -> Verdict.error(COMPILATION_ERROR);
                case 7, 8, 9, 10, 11, 12, 14 -> Verdict.error(RUNTIME_ERROR);
                default -> Verdict.error(GRADER_ERROR);
            };
        }
        return Verdict.error(GRADER_ERROR);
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
        byte[] output = Base64.getDecoder().decode(encoded.replace("\n", "").replace("\r", ""));
        if (output.length > 16384) return Verdict.error(RUNTIME_ERROR);
        var lines = new String(output, UTF_8).lines().toList();
        if (lines.size() != answers.size()) return Verdict.error(WRONG_ANSWER);
        int passed = 0;
        for (int i = 0; i < answers.size(); i++) {
            if (answers.get(i).equals(lines.get(i))) passed++;
        }
        return new Verdict(passed == answers.size() ? ACCEPTED : WRONG_ANSWER, passed);
    }
}
