package com.quantrounds.security;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.quantrounds.account.AccountService;
import com.quantrounds.account.AccountView;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
record SessionController(AccountService accounts, LoginProviders providers) {

    @GetMapping("/api/session")
    ResponseEntity<Session> session(@AuthenticationPrincipal OAuth2User user, CsrfToken csrf) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new Session(current(user).orElse(null), providers.names(), csrf.getToken()));
    }

    @GetMapping("/api/me")
    ResponseEntity<AccountView> me(@AuthenticationPrincipal OAuth2User user) {
        var account = current(user).orElseThrow(() -> new InsufficientAuthenticationException("No account"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(account);
    }

    private Optional<AccountView> current(OAuth2User user) {
        if (user == null || !(user.getAttribute("accountId") instanceof UUID id)) {
            return Optional.empty();
        }
        return accounts.findById(id);
    }

    record Session(AccountView user, List<String> providers, String csrfToken) {}
}
