package com.quantrounds.submission;

import java.math.BigDecimal;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.quantrounds.problem.GradingPrograms.Program;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class SubmissionQueue {
    enum Status { QUEUED, RUNNING, ACCEPTED, WRONG_ANSWER, COMPILATION_ERROR,
        RUNTIME_ERROR, TIME_LIMIT_EXCEEDED, GRADER_ERROR }

    record Owner(UUID accountId, UUID guestId) {
        UUID id() { return accountId != null ? accountId : guestId; }
    }
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record View(UUID id, String slug, Status status, int passed, int total, BigDecimal timeMs, Integer memoryKiB,
                OffsetDateTime finishedAt, @JsonIgnore String benchmarkSamples) {
        @JsonProperty("benchmark")
        public BenchmarkResult benchmark() {
            return benchmarkSamples == null ? null : BenchmarkResult.parse(benchmarkSamples.lines().toList());
        }
    }
    record Job(UUID id, String program, String expected, boolean benchmarkRequested) {
        List<String> answers() { return expected.lines().toList(); }
    }
    record Verdict(Status status, int passed, BigDecimal timeMs, Integer memoryKiB, String benchmarkSamples) {
        Verdict(Status status, int passed) { this(status, passed, null, null); }
        Verdict(Status status, int passed, BigDecimal timeMs, Integer memoryKiB) {
            this(status, passed, timeMs, memoryKiB, null);
        }
        static Verdict error(Status status) { return new Verdict(status, 0); }
    }

    private final JdbcClient jdbc;

    SubmissionQueue(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    Optional<View> offer(Owner owner, String slug, String source, Program program) {
        // Serialize just the short admission check across API replicas.
        jdbc.sql("SELECT pg_advisory_xact_lock(37041)").query((rs, row) -> true).single();
        boolean busy = jdbc.sql("""
                SELECT (SELECT count(*) FROM submissions WHERE status IN ('QUEUED','RUNNING')) >= 16
                OR EXISTS (SELECT FROM submissions WHERE COALESCE(account_id, guest_id) = :owner
                    AND status IN ('QUEUED','RUNNING'))
                OR (SELECT count(*) FROM submissions WHERE COALESCE(account_id, guest_id) = :owner
                    AND created_at > now() - interval '1 minute') >= 10
                """).param("owner", owner.id()).query(Boolean.class).single();
        if (busy) return Optional.empty();
        return jdbc.sql("""
                INSERT INTO submissions(id, slug, account_id, guest_id, source, program, expected, total, benchmark_requested)
                VALUES (:id, :slug, :account, :guest, :source, :program, :expected, :total, :benchmark)
                RETURNING id, slug, status, passed, total, time_ms, memory_kib AS "memoryKiB", finished_at, benchmark_samples
                """).param("id", UUID.randomUUID()).param("slug", slug)
                .param("account", owner.accountId(), Types.OTHER).param("guest", owner.guestId(), Types.OTHER)
                .param("source", owner.accountId() == null ? null : source, Types.VARCHAR)
                .param("program", program.source()).param("expected", String.join("\n", program.answers()))
                .param("total", program.answers().size()).param("benchmark", program.benchmarkRequested()).query(View.class).optional();
    }

    Optional<View> find(UUID id, Owner owner) {
        return jdbc.sql("""
                SELECT id, slug, status, passed, total, time_ms, memory_kib AS "memoryKiB",
                       CASE WHEN status = 'ACCEPTED' THEN finished_at END AS finished_at, benchmark_samples
                FROM submissions
                WHERE id = :id AND COALESCE(account_id, guest_id) = :owner
                  AND (account_id IS NOT NULL) = :signedIn
                """).param("id", id).param("owner", owner.id()).param("signedIn", owner.accountId() != null)
                .query(View.class).optional();
    }

    // Claim and commit in one statement. Never hold a DB lock during a network request.
    Optional<Job> claim() {
        return jdbc.sql("""
                UPDATE submissions SET status = 'RUNNING', started_at = now()
                WHERE id = (SELECT id FROM submissions
                    WHERE status = 'QUEUED' AND created_at > now() - interval '3 minutes'
                    ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1)
                RETURNING id, program, expected, benchmark_requested
                """).query(Job.class).optional();
    }

    void complete(UUID id, Verdict verdict) {
        jdbc.sql("""
                UPDATE submissions SET status = ?, passed = ?, time_ms = ?, memory_kib = ?, benchmark_samples = ?,
                    finished_at = now(), program = NULL, expected = NULL
                WHERE id = ? AND status = 'RUNNING'
                """).params(verdict.status().name(), verdict.passed(), verdict.timeMs(), verdict.memoryKiB(),
                        verdict.benchmarkSamples(), id)
                .update();
    }

    // Fail closed after a crash. Resubmitting an uncertain remote job can double-charge the operator.
    void expire() {
        jdbc.sql("""
                UPDATE submissions SET status = 'GRADER_ERROR', finished_at = now(), program = NULL, expected = NULL
                WHERE (status = 'RUNNING' AND started_at < now() - interval '100 seconds')
                   OR (status = 'QUEUED' AND created_at <= now() - interval '3 minutes')
                """).update();
        jdbc.sql("DELETE FROM submissions WHERE guest_id IS NOT NULL AND finished_at < now() - interval '1 day'")
                .update();
    }
}
