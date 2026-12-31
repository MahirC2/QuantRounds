package com.quantrounds.progress;

import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Repository
class ProgressStore {
    record Item(String slug, String draft, boolean bookmarked, boolean practiced, long revision,
                OffsetDateTime updatedAt) {}
    record Counts(String slug, long attempted, long accepted, OffsetDateTime lastSubmittedAt,
                  OffsetDateTime firstAcceptedAt) {}
    record Day(LocalDate date, long count) {}
    record TradingResult(String id, OffsetDateTime firstCorrectAt) {}
    record Progress(UUID accountId, List<Item> items, List<Counts> counts, List<Day> activity,
                    List<TradingResult> trading) {}
    record Changes(long revision, boolean hasDraft, String draft, Boolean bookmarked, Boolean practiced) {}

    private final JdbcClient jdbc;

    ProgressStore(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    // Use a consistent snapshot if a grader finishes work while reading the dashboard.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    Progress read(UUID account) {
        var items = jdbc.sql("""
                SELECT p.slug, p.draft, p.bookmarked, p.practiced, p.revision, p.updated_at
                FROM problem_progress p JOIN problems USING (slug)
                WHERE p.account_id = ? AND published AND bundled
                ORDER BY p.updated_at DESC, p.slug
                """).param(account).query(Item.class).list();
        var counts = jdbc.sql("""
                SELECT slug, count(*) AS attempted,
                       count(*) FILTER (WHERE status = 'ACCEPTED') AS accepted,
                       max(created_at) AS last_submitted_at,
                       min(finished_at) FILTER (WHERE status = 'ACCEPTED') AS first_accepted_at
                FROM submissions
                WHERE account_id = ? AND finished_at IS NOT NULL AND status <> 'GRADER_ERROR'
                GROUP BY slug ORDER BY slug
                """).param(account).query(Counts.class).list();
        var activity = jdbc.sql("""
                SELECT CAST(created_at AT TIME ZONE 'UTC' AS date) AS date, count(*) AS count
                FROM submissions
                WHERE account_id = ? AND finished_at IS NOT NULL AND status <> 'GRADER_ERROR'
                GROUP BY 1 ORDER BY 1
                """).param(account).query(Day.class).list();
        var trading = jdbc.sql("""
                SELECT id, first_correct_at FROM trading_progress WHERE account_id = ? ORDER BY id
                """).param(account).query(TradingResult.class).list();
        return new Progress(account, items, counts, activity, trading);
    }

    TradingResult recordTradingGrade(UUID account, String id, boolean correct) {
        return jdbc.sql("""
                INSERT INTO trading_progress(account_id, id, first_correct_at)
                VALUES (?, ?, CASE WHEN ? THEN clock_timestamp() END)
                ON CONFLICT (account_id, id) DO UPDATE
                SET first_correct_at = coalesce(trading_progress.first_correct_at, excluded.first_correct_at)
                RETURNING id, first_correct_at
                """).params(account, id, correct).query(TradingResult.class).single();
    }

    static final class UnknownProblem extends RuntimeException {}

    @Transactional
    Optional<Item> save(UUID account, String slug, Changes change) {
        if (jdbc.sql("SELECT slug FROM problems WHERE slug = ? AND published AND bundled FOR SHARE")
                .param(slug).query(String.class).optional().isEmpty()) {
            throw new UnknownProblem();
        }

        // A revision of zero can only create a row. Both races (two creators or
        // two editors) return no rows to the stale writer, preserving newer work.
        if (change.revision() == 0) {
            return jdbc.sql("""
                    INSERT INTO problem_progress(account_id, slug, draft, bookmarked, practiced)
                    VALUES (?, ?, ?, ?, ?) ON CONFLICT (account_id, slug) DO NOTHING
                    RETURNING slug, draft, bookmarked, practiced, revision, updated_at
                    """).params(account, slug, change.draft(), Boolean.TRUE.equals(change.bookmarked()),
                            Boolean.TRUE.equals(change.practiced())).query(Item.class).optional();
        }

        // Explicit null clears a draft. Omitting it preserves the existing text.
        return jdbc.sql("""
                UPDATE problem_progress SET
                    draft = CASE WHEN :hasDraft THEN :draft ELSE draft END,
                    bookmarked = coalesce(:bookmarked, bookmarked),
                    practiced = coalesce(:practiced, practiced),
                    revision = revision + 1, updated_at = clock_timestamp()
                WHERE account_id = :account AND slug = :slug AND revision = :revision
                RETURNING slug, draft, bookmarked, practiced, revision, updated_at
                """).param("account", account).param("slug", slug).param("revision", change.revision())
                .param("hasDraft", change.hasDraft()).param("draft", change.draft(), Types.VARCHAR)
                .param("bookmarked", change.bookmarked(), Types.BOOLEAN)
                .param("practiced", change.practiced(), Types.BOOLEAN).query(Item.class).optional();
    }
}
