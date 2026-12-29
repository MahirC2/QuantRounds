package com.quantrounds.progress;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;

import com.quantrounds.progress.ProgressStore.Changes;
import com.quantrounds.progress.ProgressStore.Item;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.CacheControl.noStore;

@RestController
@RequestMapping("/api")
class ProgressController {
    private static final int MAX_BODY = 128 * 1024;
    private static final Set<String> FIELDS = Set.of("accountId", "revision", "draft", "bookmarked", "practiced");
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();
    private final ProgressStore store;
    private final SubmissionHistory history;

    ProgressController(ProgressStore store, SubmissionHistory history) {
        this.store = store;
        this.history = history;
    }

    @GetMapping("/progress")
    ResponseEntity<ProgressStore.Progress> progress(@AuthenticationPrincipal OAuth2User user) {
        return ok(store.read(account(user)));
    }

    @PutMapping(path = "/progress/{slug}", consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Item> save(@AuthenticationPrincipal OAuth2User user, @PathVariable String slug,
                              HttpServletRequest request) throws IOException {
        UUID owner = account(user);
        if (!validSlug(slug)) return error(400);
        if (request.getContentLengthLong() > MAX_BODY) return error(413);
        var body = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (body.length > MAX_BODY) return error(413);
        JsonNode data;
        try {
            data = json.readTree(body);
        } catch (JacksonException invalid) {
            return error(400);
        }
        if (data == null || !data.isObject() || data.size() < 3 || !FIELDS.containsAll(data.propertyNames())
                || !data.path("accountId").isString() || !data.path("revision").isIntegralNumber()
                || !data.path("revision").canConvertToLong()
                || data.has("bookmarked") && !data.get("bookmarked").isBoolean()
                || data.has("practiced") && !data.get("practiced").isBoolean()
                || data.hasNonNull("draft") && !data.get("draft").isString()) return error(400);

        // A second tab may have changed the session since this draft was opened.
        if (!owner.toString().equals(data.get("accountId").asString())) return error(403);
        long revision = data.get("revision").asLong();
        if (revision < 0 || revision > 9_007_199_254_740_991L) return error(400);
        String draft = data.hasNonNull("draft") ? data.get("draft").asString() : null;
        if (draft != null) {
            if (draft.getBytes(UTF_8).length > 32768) return error(413);
            if (draft.indexOf('\0') >= 0 || !UTF_8.newEncoder().canEncode(draft)) return error(400);
        }
        var patch = new Changes(revision, data.has("draft"), draft,
                data.has("bookmarked") ? data.get("bookmarked").asBoolean() : null,
                data.has("practiced") ? data.get("practiced").asBoolean() : null);
        try {
            return store.save(owner, slug, patch).map(ProgressController::ok).orElseGet(() -> error(409));
        } catch (ProgressStore.UnknownProblem missing) {
            return error(404);
        }
    }

    @GetMapping("/history")
    ResponseEntity<SubmissionHistory.Page> list(@AuthenticationPrincipal OAuth2User user,
                                                @RequestParam(required = false) String slug,
                                                @RequestParam(required = false) String before) {
        if (slug != null && !validSlug(slug)) return error(400);
        UUID cursor = before == null ? null : parseId(before);
        if (before != null && cursor == null) return error(400);
        return history.list(account(user), slug, cursor).map(ProgressController::ok).orElseGet(() -> error(404));
    }

    @GetMapping("/history/{id}")
    ResponseEntity<SubmissionHistory.Detail> one(@AuthenticationPrincipal OAuth2User user, @PathVariable String id) {
        UUID key = parseId(id);
        if (key == null) return error(404);
        return history.find(account(user), key).map(ProgressController::ok).orElseGet(() -> error(404));
    }

    private static UUID account(OAuth2User user) {
        if (user != null && user.getAttribute("accountId") instanceof UUID id) return id;
        throw new InsufficientAuthenticationException("Sign in required");
    }

    private static boolean validSlug(String slug) {
        return slug.length() <= 128 && slug.matches("[a-z0-9]+(-[a-z0-9]+)*");
    }

    private static UUID parseId(String value) {
        try {
            UUID parsed = UUID.fromString(value);
            return parsed.toString().equalsIgnoreCase(value) ? parsed : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static <T> ResponseEntity<T> ok(T data) {
        return ResponseEntity.ok().cacheControl(noStore()).body(data);
    }

    private static <T> ResponseEntity<T> error(int status) {
        return ResponseEntity.status(status).cacheControl(noStore()).build();
    }
}
