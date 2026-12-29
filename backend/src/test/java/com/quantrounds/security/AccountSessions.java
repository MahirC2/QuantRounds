package com.quantrounds.security;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;

public final class AccountSessions {
    private AccountSessions() {}

    public static MockHttpSession signedIn(UUID account) {
        var roles = List.of(new SimpleGrantedAuthority("ROLE_USER"));
        var user = new DefaultOAuth2User(roles, Map.of("accountId", account), "accountId");
        var context = new SecurityContextImpl(new OAuth2AuthenticationToken(user, roles, "github"));
        var session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
        return session;
    }
}
