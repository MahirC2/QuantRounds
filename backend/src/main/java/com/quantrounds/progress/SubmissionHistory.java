package com.quantrounds.progress;

import java.math.BigDecimal;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SubmissionHistory {
    private static final int PAGE_SIZE = 20;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Entry(UUID id, String slug, String status, int passed, int total, BigDecimal timeMs, Integer memoryKiB,
                 OffsetDateTime createdAt, boolean hasSource) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Detail(UUID id, String slug, String status, int passed, int total, BigDecimal timeMs, Integer memoryKiB,
                  OffsetDateTime createdAt, boolean hasSource,
                  @JsonInclude(JsonInclude.Include.ALWAYS) String source) {}
    record Page(List<Entry> items, UUID nextCursor) {}

    private final JdbcClient jdbc;

    SubmissionHistory(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Page> list(UUID account, String slug, UUID before) {
        // Keyset pagination keeps pages stable when a newer submission arrives.
        // Resolve the anchor inside the same user and optional problem filter.
        OffsetDateTime cutoff = null;
        if (before != null) {
            cutoff = jdbc.sql("""
                    SELECT created_at FROM submissions
                    WHERE id = :id AND account_id = :account AND (:slug IS NULL OR slug = :slug)
                    """).param("id", before).param("account", account).param("slug", slug, Types.VARCHAR)
                    .query(OffsetDateTime.class).optional().orElse(null);
            if (cutoff == null) return Optional.empty();
        }
        var rows = jdbc.sql("""
                SELECT id, slug, status, passed, total, time_ms, memory_kib AS "memoryKiB",
                       created_at, source IS NOT NULL AS has_source
                FROM submissions
                WHERE account_id = :account AND (:slug IS NULL OR slug = :slug)
                  AND (CAST(:before AS uuid) IS NULL OR (created_at, id) < (:cutoff, :before))
                ORDER BY created_at DESC, id DESC LIMIT :limit
                """).param("account", account).param("slug", slug, Types.VARCHAR)
                .param("before", before, Types.OTHER).param("cutoff", cutoff, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("limit", PAGE_SIZE + 1).query(Entry.class).list();
        if (rows.size() <= PAGE_SIZE) return Optional.of(new Page(rows, null));
        var items = rows.subList(0, PAGE_SIZE);
        return Optional.of(new Page(items, items.getLast().id()));
    }

    Optional<Detail> find(UUID account, UUID id) {
        return jdbc.sql("""
                SELECT id, slug, status, passed, total, time_ms, memory_kib AS "memoryKiB",
                       created_at, source IS NOT NULL AS has_source, source
                FROM submissions WHERE account_id = ? AND id = ?
                """).params(account, id).query(Detail.class).optional();
    }
}
