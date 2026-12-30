ALTER TABLE submissions
    ADD COLUMN benchmark_requested boolean NOT NULL DEFAULT false,
    ADD COLUMN benchmark_samples text,
    ADD CONSTRAINT benchmark_samples_require_acceptance CHECK (
        benchmark_samples IS NULL OR (benchmark_requested AND status = 'ACCEPTED')
    );
