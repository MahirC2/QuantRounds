package com.quantrounds.security;

import java.util.List;
import java.util.Map;

import com.quantrounds.account.AccountService;
import com.quantrounds.account.AccountView;
import org.springframework.dao.DataAccessException;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.config.ObjectPostProcessor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.web.OAuth2LoginAuthenticationFilter;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.util.StringUtils;

// Convert only after Spring has validated the OAuth response / OIDC ID token,
// and before it puts any authenticated principal into the HTTP session.
record AccountLogin(AccountService accounts) implements ObjectPostProcessor<OAuth2LoginAuthenticationFilter> {
    @Override
    public <T extends OAuth2LoginAuthenticationFilter> T postProcess(T filter) {
        filter.setAuthenticationResultConverter(result -> {
            String provider = result.getClientRegistration().getRegistrationId();
            AccountView account = signIn(provider, result.getPrincipal());
            var roles = List.of(new SimpleGrantedAuthority("ROLE_USER"));
            var principal = new DefaultOAuth2User(roles, Map.of("accountId", account.id()), "accountId");
            return new OAuth2AuthenticationToken(principal, roles, provider);
        });
        return filter;
    }

    AccountView signIn(String provider, OAuth2User profile) {
        String subject;
        String name = profile.getAttribute("name");
        if ("github".equals(provider) && profile.getAttribute("id") instanceof Number id) {
            subject = id.toString();
            if (!StringUtils.hasText(name)) {
                name = profile.getAttribute("login");
            }
        } else if ("google".equals(provider) && profile instanceof OidcUser google) {
            subject = google.getIdToken().getSubject();
        } else {
            throw new OAuth2AuthenticationException("invalid_identity");
        }
        if (!StringUtils.hasText(subject)) {
            throw new OAuth2AuthenticationException("invalid_identity");
        }
        try {
            return accounts.signIn(provider, subject, name);
        } catch (IllegalArgumentException | DataAccessException ex) {
            throw new AuthenticationServiceException("Could not sign in to the account", ex);
        }
    }
}
