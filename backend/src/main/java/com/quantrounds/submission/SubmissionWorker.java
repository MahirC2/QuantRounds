package com.quantrounds.submission;

import java.io.IOException;

import com.quantrounds.submission.SubmissionQueue.Job;
import com.quantrounds.submission.SubmissionQueue.Verdict;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import static com.quantrounds.submission.SubmissionQueue.Status.GRADER_ERROR;

@Component
@EnableScheduling
@ConditionalOnProperty(name = "submissions.worker.enabled", matchIfMissing = true)
class SubmissionWorker {
    private static final Logger log = LoggerFactory.getLogger(SubmissionWorker.class);
    private final SubmissionQueue queue;
    private final Judge0Client judge;

    SubmissionWorker(SubmissionQueue queue, Judge0Client judge) {
        this.queue = queue;
        this.judge = judge;
    }

    @Scheduled(fixedDelay = 500)
    void process() {
        if (judge.configured()) queue.claim().ifPresent(job -> queue.complete(job.id(), grade(job)));
    }

    @Scheduled(fixedDelay = 15000)
    void cleanup() {
        queue.expire();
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
