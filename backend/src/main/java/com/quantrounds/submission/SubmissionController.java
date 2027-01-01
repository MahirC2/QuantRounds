package com.quantrounds.submission;

import java.io.IOException;
import java.util.UUID;

import com.quantrounds.billing.BillingService;
import com.quantrounds.billing.QuestionAccess;
import com.quantrounds.problem.GradingPrograms;
import com.quantrounds.submission.SubmissionQueue.Owner;
import com.quantrounds.submission.SubmissionQueue.View;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.util.WebUtils;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.CacheControl.noStore;

@RestController
@RequestMapping("/api/submissions")
class SubmissionController {
    private static final int MAX_BODY = 128 * 1024;
    private static final String GUEST_KEY = SubmissionController.class.getName() + ".guest";
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();
    private final SubmissionQueue queue;
    private final GradingPrograms programs;
    private final Judge0Client judge;
    private final BillingService billing;
    private final QuestionAccess access;
    private final boolean allowGuests;

    SubmissionController(SubmissionQueue queue, GradingPrograms programs, Judge0Client judge, BillingService billing,
                         QuestionAccess access,
                         @Value("${SUBMISSIONS_ALLOW_GUESTS:false}") boolean allowGuests) {
        this.queue = queue;
        this.programs = programs;
        this.judge = judge;
        this.billing = billing;
        this.access = access;
        this.allowGuests = allowGuests;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<View> submit(HttpServletRequest request, @AuthenticationPrincipal OAuth2User user)
            throws IOException {
        if (!judge.configured()) return error(503);
        Owner owner = owner(user, request.getSession(false));
        if (owner == null) return error(401);
        // A tab can still hold a draft from an earlier session. This hint
        // guards against an account switch, never grants access.
        String expectedOwner = request.getHeader("X-Progress-Owner");
        String actualOwner = owner.accountId() == null ? "guest" : owner.accountId().toString();
        if (expectedOwner != null && !actualOwner.equals(expectedOwner)) return error(403);
        if (request.getContentLengthLong() > MAX_BODY) return error(413);
        byte[] body = request.getInputStream().readNBytes(MAX_BODY + 1);
        if (body.length > MAX_BODY) return error(413);
        String source;
        String slug;
        try {
            var data = json.readTree(body);
            if (data == null || !data.isObject() || data.size() != 2
                    || !data.path("source").isString() || !data.path("slug").isString()) return error(400);
            source = data.get("source").asString();
            slug = data.get("slug").asString();
        } catch (JacksonException ex) {
            return error(400);
        }
        if (source.getBytes(UTF_8).length > 32768) return error(413);
        if (source.isBlank() || source.indexOf('\0') >= 0 || slug.length() > 128
                || !slug.matches("[a-z0-9]+(-[a-z0-9]+)*")) return error(400);
        if (!access.canOpenDevelopment(slug, owner.accountId())) return error(programs.isPublished(slug) ? 402 : 404);
        GradingPrograms.Program program;
        try {
            boolean benchmark = GradingPrograms.BENCHMARK_SLUG.equals(slug) && judge.benchmarksEnabled()
                    && billing.canAccessPro(owner.accountId());
            program = programs.create(slug, source, benchmark).orElse(null);
        } catch (IllegalStateException invalidSuite) {
            return error(503);
        }
        if (program == null) return error(404);
        return queue.offer(owner, slug, source, program)
                .map(view -> ResponseEntity.accepted().cacheControl(noStore()).body(view))
                .orElseGet(() -> error(429));
    }

    @GetMapping("/{id}")
    ResponseEntity<View> status(@PathVariable String id, HttpServletRequest request,
                                @AuthenticationPrincipal OAuth2User user) {
        Owner owner = owner(user, request.getSession(false));
        if (owner == null) return error(401);
        UUID key;
        try {
            key = UUID.fromString(id);
        } catch (IllegalArgumentException malformed) {
            return error(404);
        }
        return queue.find(key, owner).map(view -> ResponseEntity.ok().cacheControl(noStore()).body(view))
                .orElseGet(() -> error(404));
    }

    private Owner owner(OAuth2User user, HttpSession session) {
        if (user != null) return user.getAttribute("accountId") instanceof UUID id ? new Owner(id, null) : null;
        if (!allowGuests || session == null) return null;
        synchronized (WebUtils.getSessionMutex(session)) {
            if (session.getAttribute(GUEST_KEY) == null) session.setAttribute(GUEST_KEY, UUID.randomUUID());
            return new Owner(null, (UUID) session.getAttribute(GUEST_KEY));
        }
    }

    private static ResponseEntity<View> error(int code) {
        return ResponseEntity.status(code).cacheControl(noStore()).build();
    }
}
