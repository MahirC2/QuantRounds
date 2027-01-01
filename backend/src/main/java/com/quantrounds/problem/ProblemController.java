package com.quantrounds.problem;

import java.util.List;
import java.util.UUID;

import com.quantrounds.billing.QuestionAccess;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.springframework.http.CacheControl.noStore;

@RestController
@RequestMapping("/api/problems")
class ProblemController {

    private final ProblemBank bank;

    private final QuestionAccess access;

    ProblemController(ProblemBank bank, QuestionAccess access) {
        this.bank = bank;
        this.access = access;
    }

    @GetMapping
    List<ProblemBank.Summary> list() {
        return bank.published();
    }

    @GetMapping("/{slug}")
    ResponseEntity<Problem> detail(@PathVariable String slug, @AuthenticationPrincipal OAuth2User user) {
        var problem = bank.find(slug);
        if (problem.isEmpty()) return ResponseEntity.notFound().cacheControl(noStore()).build();
        UUID account = user != null && user.getAttribute("accountId") instanceof UUID id ? id : null;
        if (!access.canOpenDevelopment(slug, account)) return ResponseEntity.status(402).cacheControl(noStore()).build();
        return ResponseEntity.ok().cacheControl(noStore()).body(problem.get());
    }
}
