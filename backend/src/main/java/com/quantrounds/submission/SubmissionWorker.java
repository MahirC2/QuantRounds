package com.quantrounds.submission;

import java.io.IOException;
import java.time.Duration;

import com.quantrounds.submission.SubmissionQueue.Job;
import com.quantrounds.submission.SubmissionQueue.Verdict;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

import static com.quantrounds.submission.SubmissionQueue.Status.GRADER_ERROR;

@Component
@ConditionalOnProperty(name = "submissions.worker.enabled", matchIfMissing = true)
class SubmissionWorker {
    private static final Logger log = LoggerFactory.getLogger(SubmissionWorker.class);
    private final SubmissionQueue queue;
    private final Judge0Client judge;
    private final int workers;
    private final ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();

    SubmissionWorker(SubmissionQueue queue, Judge0Client judge, @Value("${JUDGE0_WORKERS:1}") int workers) {
        this.queue = queue;
        this.judge = judge;
        this.workers = judge.workers(workers);
    }

    @EventListener(ApplicationReadyEvent.class)
    void start() {
        // Each slot claims a job only after finishing its previous one. No jobs
        // wait in memory or hold a database connection while the grader runs.
        scheduler.setPoolSize(workers + 1);
        scheduler.setThreadNamePrefix("submission-");
        scheduler.initialize();
        scheduler.scheduleWithFixedDelay(queue::expire, Duration.ofSeconds(15));
        if (judge.configured()) {
            for (int i = 0; i < workers; i++) {
                scheduler.scheduleWithFixedDelay(this::process, Duration.ofMillis(500));
            }
        }
    }

    @PreDestroy
    void stop() {
        scheduler.shutdown();
    }

    void process() {
        queue.claim().ifPresent(job -> queue.complete(job.id(), grade(job)));
    }

    private Verdict grade(Job job) {
        try {
            return judge.grade(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | RuntimeException e) {
            // Exception text can include response contents, hidden arguments or credentials.
            log.warn("Grader failure for submission {} ({})", job.id(), e.getClass().getSimpleName());
        }
        return Verdict.error(GRADER_ERROR);
    }
}
