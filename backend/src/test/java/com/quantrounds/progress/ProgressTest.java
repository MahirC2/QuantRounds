package com.quantrounds.progress;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import static com.quantrounds.security.AccountSessions.signedIn;
import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "GITHUB_CLIENT_ID=", "GITHUB_CLIENT_SECRET=", "GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET=",
        "JUDGE0_URL=http://127.0.0.1:1", "SUBMISSIONS_ALLOW_GUESTS=true", "submissions.worker.enabled=false"
})
@AutoConfigureMockMvc
@Transactional
class ProgressTest {
    private static final String SLUG = "market-data-gap";
    private static final String SAVE = "/api/progress/" + SLUG;
    private static final String HISTORY = "/api/history";
    private static final String GRADE = "/api/trading/grade";
    private static final OffsetDateTime FIRST = OffsetDateTime.parse("2026-01-01T20:00:00-05:00");
    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();
    private final MockHttpSession session = signedIn(owner);

    @Autowired MockMvc mvc;
    @Autowired JdbcClient jdbc;
    @Autowired ObjectMapper json;

    @BeforeEach
    void accounts() {
        jdbc.sql("INSERT INTO accounts(id, display_name) VALUES (?, 'Coder'), (?, 'Other')")
                .params(owner, other).update();
    }

    private MockHttpServletRequestBuilder save(String changes) throws Exception {
        var response = mvc.perform(get("/api/session").session(session)).andReturn().getResponse();
        return put(SAVE).session(session).header("X-CSRF-TOKEN",
                        json.readTree(response.getContentAsByteArray()).get("csrfToken").asString())
                .contentType("application/json").content("{\"accountId\":\"" + owner + "\"," + changes + "}");
    }

    private MockHttpServletRequestBuilder grade(MockHttpSession viewer, String expectedOwner, String answer) throws Exception {
        var response = mvc.perform(get("/api/session").session(viewer)).andReturn().getResponse();
        return post(GRADE).session(viewer).header("X-Progress-Owner", expectedOwner).header("X-CSRF-TOKEN",
                        json.readTree(response.getContentAsByteArray()).get("csrfToken").asString())
                .contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("id", "without-replacement", "answer", answer)));
    }

    @Test
    void tradingGradesPersistOnlyValidAttemptsAndKeepTheFirstCorrectDateAcrossSessions() throws Exception {
        mvc.perform(grade(session, owner.toString(), "1/0")).andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("invalid"));
        mvc.perform(get("/api/progress").session(signedIn(owner))).andExpect(jsonPath("$.trading").isEmpty());
        mvc.perform(grade(session, owner.toString(), "0.30")).andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("incorrect"));
        mvc.perform(get("/api/progress").session(signedIn(owner))).andExpect(jsonPath("$.trading", hasSize(1)))
                .andExpect(jsonPath("$.trading[0].firstCorrectAt").value(nullValue()));
        var response = mvc.perform(grade(session, owner.toString(), " 3 / 10 ")).andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("correct")).andReturn().getResponse();
        String first = json.readTree(response.getContentAsByteArray()).get("firstCorrectAt").asString();
        var otherDevice = signedIn(owner);
        mvc.perform(grade(otherDevice, owner.toString(), "30%"))
                .andExpect(jsonPath("$.firstCorrectAt").value(first));
        mvc.perform(grade(otherDevice, owner.toString(), "31%"))
                .andExpect(jsonPath("$.verdict").value("incorrect"));
        mvc.perform(get("/api/progress").session(otherDevice))
                .andExpect(jsonPath("$.trading", hasSize(1)))
                .andExpect(jsonPath("$.trading[0].id").value("without-replacement"))
                .andExpect(jsonPath("$.trading[0].firstCorrectAt").value(first));
        mvc.perform(get("/api/progress").session(signedIn(other))).andExpect(jsonPath("$.trading").isEmpty());
    }

    @Test
    void tradingGuestsCanCheckAnswersAndAccountWritesRequireTheCurrentOwnerAndCsrf() throws Exception {
        mvc.perform(grade(new MockHttpSession(), "guest", "30")).andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("correct"));
        mvc.perform(grade(session, "guest", "30")).andExpect(status().isForbidden());
        mvc.perform(post(GRADE).session(session).header("X-Progress-Owner", owner.toString())
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(session)).andExpect(jsonPath("$.trading").isEmpty());
    }

    @Test
    void onlySignedInOwnersWithCurrentCsrfCanWrite() throws Exception {
        for (String path : List.of("/api/progress", HISTORY, HISTORY + "/" + UUID.randomUUID())) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        mvc.perform(put(SAVE).session(session).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(save("").content(json.writeValueAsBytes(
                        Map.of("accountId", other, "revision", 0, "bookmarked", true))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/progress").session(session)).andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void editsUseRevisionsAndDistinguishMissingEmptyAndDeletedDrafts() throws Exception {
        mvc.perform(save("\"revision\":0,\"draft\":\"my draft\",\"practiced\":true"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.slug").value(SLUG)).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.bookmarked").value(false)).andExpect(jsonPath("$.updatedAt", endsWith("Z")));
        mvc.perform(save("\"revision\":0,\"draft\":\"second creator\"")).andExpect(status().isConflict());
        mvc.perform(save("\"revision\":1,\"bookmarked\":true")).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(2)).andExpect(jsonPath("$.draft").value("my draft"));
        mvc.perform(save("\"revision\":1,\"draft\":\"stale\"")).andExpect(status().isConflict());
        mvc.perform(get("/api/progress").session(signedIn(owner)))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.accountId").value(owner.toString()))
                .andExpect(jsonPath("$.items[0].draft").value("my draft"))
                .andExpect(jsonPath("$.items[0].practiced").value(true))
                .andExpect(jsonPath("$.items[0].bookmarked").value(true))
                .andExpect(jsonPath("$.counts").isEmpty()).andExpect(jsonPath("$.activity").isEmpty());
        mvc.perform(get("/api/progress").session(signedIn(other))).andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(save("\"revision\":2,\"draft\":\"\"")).andExpect(status().isOk())
                .andExpect(jsonPath("$.draft").value("")).andExpect(jsonPath("$.practiced").value(true));
        mvc.perform(save("\"revision\":3,\"draft\":null,\"bookmarked\":false")).andExpect(status().isOk())
                .andExpect(jsonPath("$.draft").value(nullValue())).andExpect(jsonPath("$.bookmarked").value(false));
        jdbc.sql("DELETE FROM accounts WHERE id = ?").param(owner).update();
        assertThat(jdbc.sql("SELECT count(*) FROM problem_progress WHERE account_id = ?")
                .param(owner).query(Integer.class).single()).isZero();
    }

    @Test
    void bookmarkWithoutOpeningTheEditorLeavesNoDraft() throws Exception {
        mvc.perform(save("\"revision\":0,\"bookmarked\":true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.draft").value(nullValue()))
                .andExpect(jsonPath("$.bookmarked").value(true)).andExpect(jsonPath("$.practiced").value(false));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentDevicesCannotBothWriteTheSameRevision(@Autowired ProgressStore store) throws Exception {
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (long revision : List.of(0L, 1L)) {
                var barrier = new CyclicBarrier(2);
                var attempts = List.of("left", "right").stream().map(text -> pool.submit(() -> {
                    barrier.await();
                    return store.save(owner, SLUG, new ProgressStore.Changes(revision, true, text, null, null));
                })).toList();
                var results = List.of(attempts.get(0).get(), attempts.get(1).get());
                assertThat(results).filteredOn(java.util.Optional::isPresent).hasSize(1);
                var saved = store.read(owner).items().getFirst();
                assertThat(saved.revision()).isEqualTo(revision + 1);
                assertThat(saved).isEqualTo(results.stream().flatMap(java.util.Optional::stream).findFirst().orElseThrow());
            }
        } finally {
            jdbc.sql("DELETE FROM accounts WHERE id IN (?, ?)").params(owner, other).update();
        }
    }

    @Test
    void changesAreBoundedAndCannotInjectASolve() throws Exception {
        for (String changes : List.of("\"draft\":\"x\"", "\"revision\":0", "\"revision\":1.5,\"draft\":null",
                "\"revision\":-1,\"bookmarked\":true", "\"revision\":0,\"draft\":false",
                "\"revision\":0,\"solved\":true", "\"revision\":0,\"practiced\":null",
                "\"revision\":0,\"bookmarked\":\"true\"", "\"revision\":0,\"draft\":\"\\u0000\"",
                "\"revision\":0,\"draft\":\"x\",\"draft\":\"y\"")) {
            mvc.perform(save(changes)).andExpect(status().isBadRequest());
        }
        mvc.perform(save("").content("x".repeat(131073))).andExpect(status().is(413));
        mvc.perform(save("\"revision\":0,\"draft\":\"" + "ü".repeat(16385) + "\""))
                .andExpect(status().is(413));
        mvc.perform(save("\"revision\":0,\"draft\":\"" + "ü".repeat(16384) + "\"")).andExpect(status().isOk());
        jdbc.sql("UPDATE problems SET published = false WHERE slug = ?").param(SLUG).update();
        mvc.perform(get("/api/progress").session(session)).andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(save("\"revision\":1,\"practiced\":true")).andExpect(status().isNotFound());
    }

    private UUID recordResult(UUID account, String slug, String status, OffsetDateTime created) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO submissions(id, account_id, slug, status, passed, total, created_at, finished_at)
                VALUES (?, ?, ?, ?, ?, 12, ?, now())
                """).params(id, account, slug, status, status.equals("ACCEPTED") ? 12 : 0, created).update();
        return id;
    }

    @Test
    void statsUseOnlyGradedResultsAndUtcCreationDays() throws Exception {
        UUID legacy = recordResult(owner, SLUG, "ACCEPTED", FIRST);
        jdbc.sql("UPDATE submissions SET finished_at = created_at + interval '2 minutes' WHERE id = ?")
                .param(legacy).update();
        recordResult(owner, SLUG, "COMPILATION_ERROR", FIRST.plusHours(1));
        recordResult(owner, SLUG, "ACCEPTED", FIRST.plusDays(1));
        recordResult(owner, SLUG, "GRADER_ERROR", FIRST.plusDays(2));
        recordResult(other, SLUG, "ACCEPTED", FIRST.plusDays(3));
        jdbc.sql("""
                INSERT INTO submissions(id, account_id, slug, total, program, expected)
                VALUES (?, ?, ?, 12, 'private program', 'private answers')
                """).params(UUID.randomUUID(), owner, SLUG).update();
        mvc.perform(get("/api/progress").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.counts", hasSize(1)))
                .andExpect(jsonPath("$.counts[0].slug").value(SLUG))
                .andExpect(jsonPath("$.counts[0].attempted").value(3))
                .andExpect(jsonPath("$.counts[0].accepted").value(2))
                .andExpect(jsonPath("$.counts[0].lastSubmittedAt").value("2026-01-03T01:00:00Z"))
                .andExpect(jsonPath("$.counts[0].firstAcceptedAt").value("2026-01-02T01:02:00Z"))
                .andExpect(jsonPath("$.activity", hasSize(2)))
                .andExpect(jsonPath("$.activity[0].date").value("2026-01-02"))
                .andExpect(jsonPath("$.activity[0].count").value(2))
                .andExpect(jsonPath("$.activity[1].count").value(1));
        mvc.perform(get(HISTORY + "/" + legacy).session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value(nullValue())).andExpect(jsonPath("$.hasSource").value(false));
        mvc.perform(get(HISTORY).session(session)).andExpect(jsonPath("$.items", hasSize(5)))
                .andExpect(jsonPath("$.items[0].status").value("QUEUED"))
                .andExpect(jsonPath("$.items[0].program").doesNotExist())
                .andExpect(jsonPath("$.items[0].expected").doesNotExist());
    }

    @Test
    void historyPagesStayStableAcrossInsertsTiesFiltersAndOtherUsers() throws Exception {
        for (int i = 0; i < 21; i++) recordResult(owner, SLUG, "WRONG_ANSWER", FIRST);
        UUID excluded = recordResult(owner, "tightest-spread", "ACCEPTED", FIRST.plusDays(1));
        UUID foreign = recordResult(other, SLUG, "ACCEPTED", FIRST.plusDays(2));
        var page = mvc.perform(get(HISTORY).session(session).param("slug", SLUG))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items", hasSize(20)))
                .andExpect(jsonPath("$.items[0].source").doesNotExist())
                .andExpect(jsonPath("$.items[0].createdAt").value("2026-01-02T01:00:00Z"))
                .andReturn().getResponse().getContentAsString(UTF_8);
        var data = json.readTree(page);
        String before = data.get("nextCursor").asString();
        assertThat(before).isEqualTo(data.get("items").get(19).get("id").asString());
        recordResult(owner, SLUG, "ACCEPTED", FIRST.plusDays(3));
        var next = mvc.perform(get(HISTORY).session(session).param("slug", SLUG).param("before", before))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.nextCursor").value(nullValue())).andReturn().getResponse();
        String remaining = json.readTree(next.getContentAsByteArray()).get("items").get(0).get("id").asString();
        assertThat(page).doesNotContain(remaining);
        for (UUID invalid : List.of(excluded, foreign)) {
            mvc.perform(get(HISTORY).session(session).param("slug", SLUG).param("before", invalid.toString()))
                    .andExpect(status().isNotFound());
        }
        mvc.perform(get(HISTORY).session(session).param("before", "bad")).andExpect(status().isBadRequest());
        mvc.perform(get(HISTORY).session(session).param("before", excluded.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(20)));
    }
}
