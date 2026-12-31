package com.quantrounds.problem;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "GITHUB_CLIENT_ID=", "GITHUB_CLIENT_SECRET=", "GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET="
})
@AutoConfigureMockMvc
@Transactional
class ProblemBankTest {

    @Autowired MockMvc mvc;
    @Autowired ProblemBank bank;
    @Autowired JdbcClient jdbc;
    @Autowired ObjectMapper json;

    @Test
    void guestCanBrowseOrderedSummariesAndOpenPublicExamples() throws Exception {
        var response = mvc.perform(get("/api/problems"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("market-data-gap"))
                .andExpect(jsonPath("$[0].position").value(1))
                .andExpect(jsonPath("$[1].slug").value("tightest-spread"))
                .andReturn().getResponse();
        var summaries = json.readTree(response.getContentAsByteArray());
        for (var summary : summaries) {
            assertThat(summary.propertyNames()).containsExactlyInAnyOrder(
                    "position", "slug", "title", "summary", "topic", "difficulty", "caseCount");
            var detail = mvc.perform(get("/api/problems/{slug}", summary.get("slug").asString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.cases[0].input").isString())
                    .andExpect(jsonPath("$.cases[0].expected").isString())
                    .andExpect(jsonPath("$.functionName").isString())
                    .andExpect(jsonPath("$.reference").isString())
                    .andReturn().getResponse();
            var problem = json.readTree(detail.getContentAsByteArray());
            assertThat(problem.get("title")).isEqualTo(summary.get("title"));
            assertThat(problem.get("cases").size()).isEqualTo(summary.get("caseCount").asInt());
            assertThat(problem.get("cases").get(0).propertyNames()).containsExactlyInAnyOrder("input", "expected");
        }
    }

    @Test
    void refreshingUpdatesChangedContentOnceAndPreservesPublicationChoices() throws Exception {
        jdbc.sql("""
                UPDATE problems SET published = false, content = content || '{"title":"Old title"}'
                WHERE slug = 'market-data-gap'
                """).update();
        long before = revision();
        bank.run(null);
        bank.run(null);
        assertThat(revision()).isEqualTo(before + 1);
        mvc.perform(get("/api/problems")).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].slug", not(hasItem("market-data-gap"))));
        mvc.perform(get("/api/problems/market-data-gap")).andExpect(status().isNotFound());
        jdbc.sql("UPDATE problems SET published = true WHERE slug = 'market-data-gap'").update();
        mvc.perform(get("/api/problems/market-data-gap")).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Market Data Gap"));
    }

    @Test
    void removingASourceRetiresItsSlugWithoutDeletingTheRecord() throws Exception {
        jdbc.sql("""
                INSERT INTO problems (slug, content)
                SELECT 'retired-example', content || '{"slug":"retired-example"}'
                FROM problems WHERE slug = 'market-data-gap'
                """).update();
        bank.run(null);
        assertThat(jdbc.sql("SELECT bundled FROM problems WHERE slug = 'retired-example'")
                .query(Boolean.class).single()).isFalse();
        mvc.perform(get("/api/problems/retired-example")).andExpect(status().isNotFound());
        mvc.perform(get("/api/problems")).andExpect(jsonPath("$[*].slug", not(hasItem("retired-example"))));
    }

    @Test
    void rejectsNonPublicFieldsBeforeImportingAnyFiles(@TempDir Path directory) throws Exception {
        var first = new ClassPathResource("problems/market-data-gap.json");
        var detail = new ClassPathResource("problems/tightest-spread.json").getContentAsString(StandardCharsets.UTF_8);
        var invalid = Files.writeString(directory.resolve("tightest-spread.json"),
                detail.replaceFirst("\\{", "{\"gradingCases\": [],"));
        var resources = mock(ResourcePatternResolver.class);
        when(resources.getResources(anyString())).thenReturn(new Resource[] {first, new FileSystemResource(invalid)});
        var importer = new ProblemBank(jdbc, resources);
        jdbc.sql("DELETE FROM problems WHERE slug = 'market-data-gap'").update();

        assertThatIllegalArgumentException().isThrownBy(() -> importer.run(null))
                .withMessageContaining("tightest-spread.json");
        assertThat(bank.find("market-data-gap")).isEmpty();
    }

    @Test
    void guestPermissionsAreLimitedToReadOnlyPublicPaths() throws Exception {
        mvc.perform(get("/api/problems/unknown")).andExpect(status().isNotFound());
        mvc.perform(get("/api/problems/market-data-gap/private")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/problems")).andExpect(status().isForbidden());
        mvc.perform(post("/api/problems/market-data-gap")).andExpect(status().isForbidden());
    }

    private long revision() {
        return jdbc.sql("SELECT revision FROM problems WHERE slug = 'market-data-gap'").query(Long.class).single();
    }
}
