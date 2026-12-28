package com.quantrounds.security;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.quantrounds.account.AccountService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import jakarta.annotation.PreDestroy;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.util.MultiValueMap;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.ObjectMapper;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "GITHUB_CLIENT_ID=github-test", "GITHUB_CLIENT_SECRET=local-only",
        "GOOGLE_CLIENT_ID=google-test", "GOOGLE_CLIENT_SECRET=local-only",
        "APP_PUBLIC_URL=https://frontend.example/", "SESSION_COOKIE_SECURE=false"
})
class OAuthLoginTest {
    private static final long SUBJECT = ThreadLocalRandom.current().nextLong(1L << 54, Long.MAX_VALUE);

    @LocalServerPort int port;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired AccountService accounts;
    private final HttpClient browser = HttpClient.newHttpClient(); // Never follows provider redirects.

    @AfterEach
    void close() {
        browser.close();
        jdbc.update("""
                delete from accounts where id in (
                    select account_id from account_identities where subject = ?
                )
                """, Long.toString(SUBJECT));
    }

    @Test
    void guestLogoutWithoutCsrfIsForbiddenOverHttp() throws Exception {
        String cookie = sessionCookie(send(request("/api/session")));
        var result = send(request("/api/logout").header("Cookie", cookie)
                .POST(HttpRequest.BodyPublishers.noBody()));
        assertThat(result.statusCode()).isEqualTo(403);
        assertThat(json.readTree(result.body()).get("error").asString()).isEqualTo("Forbidden");
    }

    @Test
    void githubCallbackRotatesSessionAndLogoutRequiresFreshCsrfToken() throws Exception {
        var guest = send(request("/api/session"));
        String oldCookie = sessionCookie(guest);
        var before = json.readTree(guest.body());
        assertThat(before.propertyNames()).containsExactlyInAnyOrder("user", "providers", "csrfToken");
        assertThat(before.get("providers").toString()).isEqualTo("[\"github\",\"google\"]");

        String state = start("github", "https://github.com/login/oauth/authorize", oldCookie).getFirst("state");
        var callback = send(request("/login/oauth2/code/github?code=local&state=" + state
                + "&redirect=https://elsewhere.example").header("Cookie", oldCookie));
        assertThat(callback.statusCode()).isEqualTo(302);
        assertThat(callback.headers().firstValue("Location")).contains("/");
        String cookie = sessionCookie(callback);
        assertThat(cookie).isNotEqualTo(oldCookie);
        assertThat(send(request("/api/me").header("Cookie", oldCookie)).statusCode()).isEqualTo(401);

        var response = send(request("/api/session").header("Cookie", cookie));
        assertThat(response.headers().firstValue("Cache-Control")).contains("no-store");
        var session = json.readTree(response.body());
        var user = session.get("user");
        assertThat(user.propertyNames()).containsExactlyInAnyOrder("id", "displayName");
        assertThat(user.get("displayName").asString()).isEqualTo("test-login");
        UUID id = UUID.fromString(user.get("id").asString());
        assertThat(jdbc.queryForObject("select subject from account_identities where account_id = ?",
                String.class, id)).isEqualTo(Long.toString(SUBJECT));

        var logout = request("/api/logout").header("Cookie", cookie).POST(HttpRequest.BodyPublishers.noBody());
        assertThat(send(logout).statusCode()).isEqualTo(403);
        assertThat(send(logout.setHeader("X-CSRF-TOKEN", before.get("csrfToken").asString())).statusCode())
                .isEqualTo(403);
        var me = send(request("/api/me").header("Cookie", cookie));
        assertThat(me.statusCode()).isEqualTo(200);
        assertThat(json.readTree(me.body())).isEqualTo(user);
        assertThat(send(logout.setHeader("X-CSRF-TOKEN", session.get("csrfToken").asString())).statusCode())
                .isEqualTo(204);
        assertThat(send(request("/api/me").header("Cookie", cookie)).statusCode()).isEqualTo(401);
    }

    @Test
    void googleChecksSignedIdTokenAndPersistsItsSubject(@Autowired LocalProvider provider) throws Exception {
        String cookie = sessionCookie(send(request("/api/session")));
        var params = start("google", "https://accounts.google.com/o/oauth2/v2/auth", cookie);
        String nonce = params.getFirst("nonce");
        assertThat(nonce).isNotBlank();
        provider.issueToken(URLDecoder.decode(nonce, UTF_8));
        var callback = send(request("/login/oauth2/code/google?code=local&state=" + params.getFirst("state"))
                .header("Cookie", cookie));
        assertThat(callback.headers().firstValue("Location")).contains("/");
        var me = send(request("/api/me").header("Cookie", sessionCookie(callback)));
        assertThat(me.statusCode()).isEqualTo(200);
        var user = json.readTree(me.body());
        assertThat(user.get("displayName").asString()).isEqualTo("Google member");
        assertThat(jdbc.queryForObject("""
                select subject from account_identities where account_id = ? and provider = 'google'
                """, String.class, UUID.fromString(user.get("id").asString()))).isEqualTo(Long.toString(SUBJECT));
    }

    @Test
    void googleDenialOnlyRedirectsToFixedErrorPath() throws Exception {
        String cookie = sessionCookie(send(request("/api/session")));
        String state = start("google", "https://accounts.google.com/o/oauth2/v2/auth", cookie).getFirst("state");
        var denial = send(request("/login/oauth2/code/google?error=access_denied&state=" + state)
                .header("Cookie", cookie));
        assertThat(denial.statusCode()).isEqualTo(302);
        assertThat(denial.headers().firstValue("Location")).contains("/?auth=error");
        assertThat(send(request("/api/me").header("Cookie", cookie)).statusCode()).isEqualTo(401);
    }

    @Test
    void anEmailAloneNeverIdentifiesAnAccount() {
        var login = new AccountLogin(accounts);
        var profile = new DefaultOAuth2User(List.of(), Map.of("email", "member@example.org"), "email");
        assertThatThrownBy(() -> login.signIn("google", profile)).isInstanceOf(OAuth2AuthenticationException.class);
        assertThatThrownBy(() -> login.signIn("github", profile)).isInstanceOf(OAuth2AuthenticationException.class);
    }

    private MultiValueMap<String, String> start(String provider, String endpoint, String cookie) throws Exception {
        var result = send(request("/oauth2/authorization/" + provider)
                .header("Cookie", cookie).header("X-Forwarded-Host", "elsewhere.example"));
        assertThat(result.statusCode()).isEqualTo(302);
        String location = result.headers().firstValue("Location").orElseThrow();
        assertThat(URLDecoder.decode(location, UTF_8)).startsWith(endpoint + "?")
                .contains("redirect_uri=https://frontend.example/login/oauth2/code/" + provider)
                .doesNotContain("local-only", "elsewhere.example");
        var params = UriComponentsBuilder.fromUriString(location).build(true).getQueryParams();
        assertThat(params.getFirst("state")).isNotBlank();
        return params;
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
    }

    private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        return browser.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String sessionCookie(HttpResponse<?> response) {
        String cookie = response.headers().firstValue("Set-Cookie").orElseThrow();
        assertThat(cookie).startsWith("QRSESSION=").contains("HttpOnly", "SameSite=Lax");
        return cookie.split(";")[0];
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class LocalProvider {
        private HttpServer server;
        private RSAKey key;
        private volatile String idToken;

        void issueToken(String nonce) throws JOSEException {
            Instant now = Instant.now();
            var claims = new JWTClaimsSet.Builder().issuer("https://accounts.google.com")
                    .audience("google-test").subject(Long.toString(SUBJECT)).claim("nonce", nonce)
                    .issueTime(Date.from(now)).expirationTime(Date.from(now.plusSeconds(300))).build();
            var token = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
            token.sign(new RSASSASigner(key));
            idToken = token.serialize();
        }

        @Bean
        @Primary
        LoginProviders localProviders(Environment env) throws IOException, JOSEException {
            server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/token", exchange -> respond(exchange,
                    "{\"access_token\":\"local-token\",\"token_type\":\"Bearer\",\"scope\":\"read:user\"}"));
            server.createContext("/user", exchange -> respond(exchange,
                    "{\"id\":" + SUBJECT + ",\"login\":\"test-login\",\"email\":\"member@example.org\"}"));
            key = new RSAKeyGenerator(2048).keyID("test-only").generate();
            server.createContext("/keys", exchange -> respond(exchange, new JWKSet(key.toPublicJWK()).toString()));
            server.createContext("/google/token", exchange -> respond(exchange, """
                    {"access_token":"local","token_type":"Bearer","scope":"openid profile","id_token":"%s"}
                    """.formatted(idToken)));
            server.createContext("/google/user", exchange -> respond(exchange, """
                    {"sub":"%s","name":"Google member","email":"member@example.org"}
                    """.formatted(SUBJECT)));
            server.start();
            var configured = LoginProviders.configured(env);
            String base = "http://127.0.0.1:" + server.getAddress().getPort();
            var github = ClientRegistration.withClientRegistration(configured.findByRegistrationId("github"))
                    .tokenUri(base + "/token").userInfoUri(base + "/user").build();
            var google = ClientRegistration.withClientRegistration(configured.findByRegistrationId("google"))
                    .tokenUri(base + "/google/token").userInfoUri(base + "/google/user")
                    .jwkSetUri(base + "/keys").build();
            return new LoginProviders(List.of(github, google));
        }

        @PreDestroy
        void stop() {
            server.stop(0);
        }

        private static void respond(HttpExchange exchange, String json) throws IOException {
            try (exchange) {
                byte[] body = json.getBytes(UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
        }
    }
}
