package com.quantrounds.security;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "GITHUB_CLIENT_ID=", "GITHUB_CLIENT_SECRET=", "GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET="
})
@AutoConfigureMockMvc
class GuestSecurityTest {
    @Autowired MockMvc mvc;

    @Test
    void guestSessionHasNoGeneratedUserOrLoginPrompt(@Autowired ApplicationContext context) throws Exception {
        assertThat(context.getBeansOfType(UserDetailsService.class)).isEmpty();
        mvc.perform(get("/api/session"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.user").value(nullValue()))
                .andExpect(jsonPath("$.providers").isEmpty())
                .andExpect(jsonPath("$.csrfToken").isString());
        mvc.perform(get("/api/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("WWW-Authenticate"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("{\"error\":\"Unauthorized\"}"));
        mvc.perform(post("/api/logout")).andExpect(status().isForbidden());
    }

    @Test
    void onlyCompleteProviderPairsAreAdvertised() {
        var env = new MockEnvironment()
                .withProperty("GITHUB_CLIENT_ID", "local-id")
                .withProperty("GOOGLE_CLIENT_SECRET", "local-secret");
        assertThat(LoginProviders.configured(env).names()).isEmpty();
        env.setProperty("GITHUB_CLIENT_SECRET", "local-secret");
        var providers = LoginProviders.configured(env);
        assertThat(providers.names()).containsExactly("github");
        assertThat(providers.findByRegistrationId("github").getRedirectUri())
                .isEqualTo("http://127.0.0.1:3000/login/oauth2/code/github");
        env.setProperty("APP_PUBLIC_URL", "https://example.org/malicious-path");
        assertThatIllegalArgumentException().isThrownBy(() -> LoginProviders.configured(env));
    }
}
