package com.quantrounds.submission;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

record BenchmarkResult(String workload, List<Sample> baseline, List<Sample> candidate) {
    private static final long MAX_RATE = 32_768_000_000_000L; // The 32,768-update tape in one nanosecond.
    private static final Pattern TRIAL = Pattern.compile("([1-9]\\d{0,13}) (\\d{1,10}) ([1-9]\\d{0,13}) (\\d{1,10})");
    static final int TRIAL_COUNT = 3;

    record Sample(long updatesPerSecond, long p99Ns) {}

    static BenchmarkResult parse(List<String> lines) {
        if (lines.size() != TRIAL_COUNT) return null;
        var baseline = new ArrayList<Sample>(TRIAL_COUNT);
        var candidate = new ArrayList<Sample>(TRIAL_COUNT);
        for (String line : lines) {
            var fields = TRIAL.matcher(line);
            if (!fields.matches()) return null;
            var first = new Sample(Long.parseLong(fields.group(1)), Long.parseLong(fields.group(2)));
            var second = new Sample(Long.parseLong(fields.group(3)), Long.parseLong(fields.group(4)));
            if (!valid(first) || !valid(second)) return null;
            baseline.add(first);
            candidate.add(second);
        }
        return new BenchmarkResult("order-book-v1", List.copyOf(baseline), List.copyOf(candidate));
    }

    private static boolean valid(Sample sample) {
        return sample.updatesPerSecond() <= MAX_RATE && sample.p99Ns() <= 3_000_000_000L;
    }
}
