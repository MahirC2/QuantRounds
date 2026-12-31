package com.quantrounds.problem;

import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.TreeMap;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.Assert;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

@Service
class ProblemBank implements ApplicationRunner {

    private final JdbcClient jdbc;
    private final ResourcePatternResolver resources;
    private final JsonMapper json = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    ProblemBank(JdbcClient jdbc, ResourcePatternResolver resources) {
        this.jdbc = jdbc;
        this.resources = resources;
    }

    @Override
    @Transactional(rollbackFor = IOException.class)
    public void run(ApplicationArguments args) throws IOException {
        // Validate the complete set before writing, then lock rows in a consistent order.
        var problems = new TreeMap<String, Problem>();
        var positions = new HashSet<Integer>();
        for (var file : resources.getResources("classpath*:problems/*.json")) {
            Problem problem;
            try {
                problem = json.readValue(file.getContentAsByteArray(), Problem.class);
            } catch (RuntimeException e) {
                throw new IllegalArgumentException("Invalid problem in " + file.getFilename(), e);
            }
            Assert.notNull(problem, "Empty problem in " + file.getFilename());
            Assert.isTrue((problem.slug() + ".json").equals(file.getFilename()),
                    "Filename must match problem slug " + problem.slug());
            Assert.isNull(problems.put(problem.slug(), problem), "Duplicate slug " + problem.slug());
            Assert.isTrue(positions.add(problem.position()), "Duplicate position " + problem.position());
        }
        Assert.notEmpty(problems, "Missing problem bundle");

        // Content is source-controlled. The operator's publishing decision is independent.
        for (var problem : problems.values()) {
            jdbc.sql("""
                    INSERT INTO problems (slug, content) VALUES (?, CAST(? AS jsonb))
                    ON CONFLICT (slug) DO UPDATE
                    SET content = excluded.content, revision = problems.revision + 1,
                        bundled = true, updated_at = CURRENT_TIMESTAMP
                    WHERE NOT problems.bundled OR problems.content IS DISTINCT FROM excluded.content
                    """).params(problem.slug(), json.writeValueAsString(problem)).update();
        }
        jdbc.sql("UPDATE problems SET bundled = false WHERE bundled AND slug NOT IN (:slugs)")
                .param("slugs", problems.keySet()).update();
    }

    record Summary(int position, String slug, String title, String summary, String topic, String difficulty, int caseCount) {}

    List<Summary> published() {
        return jdbc.sql("""
                SELECT (content->>'position')::int AS position, slug, content->>'title' AS title, content->>'summary' AS summary,
                       content->>'topic' AS topic, content->>'difficulty' AS difficulty,
                       jsonb_array_length(content->'cases') AS case_count
                FROM problems WHERE published AND bundled
                ORDER BY (content->>'position')::int, slug
                """).query(Summary.class).list();
    }

    Optional<Problem> find(String slug) {
        return jdbc.sql("SELECT content FROM problems WHERE published AND bundled AND slug = ?")
                .param(slug).query(String.class).optional().map(body -> json.readValue(body, Problem.class));
    }
}
