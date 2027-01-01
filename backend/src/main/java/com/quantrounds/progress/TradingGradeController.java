package com.quantrounds.progress;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import com.quantrounds.billing.QuestionAccess;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.springframework.http.CacheControl.noStore;

@RestController
class TradingGradeController {
    private static final int MAX_BODY = 1024;
    private static final Pattern DECIMAL = Pattern.compile("[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)");
    private static final String SPACE = "[\\x09-\\x0d\\x20\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]";
    private static final Pattern EDGES = Pattern.compile("^" + SPACE + "+|" + SPACE + "+$");
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();
    private final Map<String, AnswerKey> answers;
    private final ProgressStore store;
    private final QuestionAccess access;

    private record AnswerKey(double answer, String unit) {}
    record Grade(String verdict, OffsetDateTime firstCorrectAt) {}

    TradingGradeController(ProgressStore store, QuestionAccess access) throws IOException {
        this.store = store;
        this.access = access;
        try (var input = new ClassPathResource("trading-answers.json").getInputStream()) {
            answers = Map.copyOf(json.readValue(input, new TypeReference<Map<String, AnswerKey>>() {}));
        }
    }

    @PostMapping(path = "/api/trading/grade", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Grade> grade(HttpServletRequest request, @AuthenticationPrincipal OAuth2User user)
            throws IOException {
        UUID account = null;
        if (user != null) {
            if (!(user.getAttribute("accountId") instanceof UUID id)) return reject(403);
            account = id;
        }
        String expectedOwner = account == null ? "guest" : account.toString();
        if (!expectedOwner.equals(request.getHeader("X-Progress-Owner"))) return reject(403);
        if (request.getContentLengthLong() > MAX_BODY) return reject(413);
        byte[] body = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (body.length > MAX_BODY) return reject(413);

        JsonNode data;
        try {
            data = json.readTree(body);
        } catch (JacksonException ex) {
            return reject(400);
        }
        if (data == null || !data.isObject() || data.size() != 2
                || !data.path("id").isString() || !data.path("answer").isString()) return reject(400);
        String id = data.get("id").asString();
        String answer = data.get("answer").asString();
        if (id.length() > 128 || !id.matches("[a-z0-9]+(-[a-z0-9]+)*") || answer.length() > 32) return reject(400);
        AnswerKey key = answers.get(id);
        if (key == null) return reject(404);
        if (!access.canOpenTrading(id, account)) return reject(402);

        String verdict = check(answer, key);
        boolean correct = verdict.equals("correct");
        OffsetDateTime firstCorrectAt = null;
        if (account != null && !verdict.equals("invalid")) {
            var result = store.recordTradingGrade(account, id, correct);
            if (correct) firstCorrectAt = result.firstCorrectAt();
        } else if (correct) {
            firstCorrectAt = OffsetDateTime.now(ZoneOffset.UTC);
        }
        return ResponseEntity.ok().cacheControl(noStore()).body(new Grade(verdict, firstCorrectAt));
    }

    private static String check(String input, AnswerKey key) {
        // Keep the numeric syntax aligned with the standalone Trading grader.
        String raw = EDGES.matcher(input).replaceAll("").replace('−', '-');
        boolean percent = "%".equals(key.unit());
        boolean explicitPercent = percent && raw.endsWith("%");
        String number = explicitPercent ? raw.substring(0, raw.length() - 1) : raw;
        String[] parts = number.split("/", -1);
        if (parts.length > 2) return "invalid";
        for (int index = 0; index < parts.length; index++) {
            parts[index] = EDGES.matcher(parts[index]).replaceAll("");
            if (!DECIMAL.matcher(parts[index]).matches()) return "invalid";
        }
        double numerator = Double.parseDouble(parts[0]);
        double denominator = parts.length == 2 ? Double.parseDouble(parts[1]) : 1;
        if (denominator == 0) return "invalid";
        double scale = percent && parts.length == 2 && !explicitPercent ? 100 : 1;
        double value = numerator / denominator * scale;
        if (!Double.isFinite(value)) return "invalid";
        double tolerance = key.answer() == 0 ? 1e-9 : Math.min(1e-9, Math.abs(key.answer()) * 1e-6);
        return Math.abs(value - key.answer()) < tolerance ? "correct" : "incorrect";
    }

    private static ResponseEntity<Grade> reject(int status) {
        return ResponseEntity.status(status).cacheControl(noStore()).build();
    }
}
