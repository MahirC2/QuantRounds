package com.quantrounds.security;

import com.quantrounds.account.AccountService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

    @Bean
    LoginProviders loginProviders(Environment env) {
        return LoginProviders.configured(env);
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, LoginProviders providers, AccountService accounts) {
        http.authorizeHttpRequests(access -> access
                        .requestMatchers(HttpMethod.GET, "/api/health", "/api/session", "/api/billing", "/api/billing/access").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/problems", "/api/problems/{slug}").permitAll()
                        // The controller checks account or guest-session ownership. POST still requires CSRF.
                        .requestMatchers(HttpMethod.POST, "/api/submissions", "/api/trading/grade", "/api/billing/webhook").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/submissions/{id}").permitAll()
                        .anyRequest().authenticated())
                .csrf(csrf -> csrf.ignoringRequestMatchers(PathPatternRequestMatcher.withDefaults()
                        .matcher(HttpMethod.POST, "/api/billing/webhook")))
                .requestCache(cache -> cache.disable())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, exception) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write("{\"error\":\"Unauthorized\"}");
                        })
                        // Avoid a second, unauthenticated dispatch to /error on CSRF rejection.
                        .accessDeniedHandler((request, response, exception) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write("{\"error\":\"Forbidden\"}");
                        }))
                .logout(logout -> logout
                        .logoutUrl("/api/logout")
                        .deleteCookies("QRSESSION")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)));

        if (!providers.names().isEmpty()) {
            var clients = new HttpSessionOAuth2AuthorizedClientRepository();
            http.oauth2Login(login -> login
                    .loginPage("/")
                    .clientRegistrationRepository(providers)
                    .authorizedClientRepository(clients)
                    .withObjectPostProcessor(new AccountLogin(accounts))
                    .successHandler((request, response, auth) -> {
                        // Login is the only use of the provider token.
                        String id = ((OAuth2AuthenticationToken) auth).getAuthorizedClientRegistrationId();
                        clients.removeAuthorizedClient(id, auth, request, response);
                        redirect(response, "/");
                    })
                    .failureHandler((request, response, exception) -> redirect(response, "/?auth=error")));
        }
        return http.build();
    }

    private static void redirect(HttpServletResponse response, String path) {
        response.setStatus(HttpServletResponse.SC_FOUND);
        response.setHeader(HttpHeaders.LOCATION, path);
    }
}
