-- Measurements are optional for existing submissions and graders without telemetry.
-- Judge0 returns CPU seconds and peak KiB for the whole execution.
ALTER TABLE submissions
    ADD COLUMN time_ms numeric(8,3) CHECK (time_ms BETWEEN 0 AND 60000),
    ADD COLUMN memory_kib integer CHECK (memory_kib BETWEEN 0 AND 1048576),
    ADD CONSTRAINT submission_metrics_require_execution CHECK (
        (time_ms IS NULL AND memory_kib IS NULL)
        OR status IN ('ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED', 'RUNTIME_ERROR')
    );
