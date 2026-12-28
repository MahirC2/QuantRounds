package com.quantrounds.security;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import org.springframework.core.env.Environment;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.util.StringUtils;

// Spring's InMemoryClientRegistrationRepository requires at least one client.
// An empty registry is a valid guest-only installation here.
record LoginProviders(List<ClientRegistration> registrations) implements ClientRegistrationRepository {

    static LoginProviders configured(Environment env) {
        URI origin = URI.create(env.getProperty("APP_PUBLIC_URL", "http://127.0.0.1:3000"));
        if (origin.getHost() == null || !("https".equals(origin.getScheme()) || "http".equals(origin.getScheme()))
                || origin.getUserInfo() != null || origin.getQuery() != null || origin.getFragment() != null
                || !List.of("", "/").contains(origin.getPath())) {
            throw new IllegalArgumentException("APP_PUBLIC_URL must be an HTTP(S) origin");
        }
        var clients = Stream.of(CommonOAuth2Provider.GITHUB, CommonOAuth2Provider.GOOGLE)
                .filter(p -> StringUtils.hasText(env.getProperty(p.name() + "_CLIENT_ID"))
                        && StringUtils.hasText(env.getProperty(p.name() + "_CLIENT_SECRET")))
                .map(p -> {
                    String id = p.name().toLowerCase(Locale.ROOT);
                    var builder = p.getBuilder(id)
                            .clientId(env.getRequiredProperty(p.name() + "_CLIENT_ID"))
                            .clientSecret(env.getRequiredProperty(p.name() + "_CLIENT_SECRET"))
                            .redirectUri(origin.resolve("/login/oauth2/code/" + id).toString());
                    if (p == CommonOAuth2Provider.GOOGLE) {
                        builder.scope("openid", "profile");
                    }
                    return builder.build();
                }).toList();
        return new LoginProviders(clients);
    }

    List<String> names() {
        return registrations.stream().map(ClientRegistration::getRegistrationId).toList();
    }

    @Override
    public ClientRegistration findByRegistrationId(String id) {
        return registrations.stream().filter(client -> client.getRegistrationId().equals(id))
                .findFirst().orElse(null);
    }
}
