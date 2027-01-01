package com.quantrounds.problem;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.stereotype.Service;
import org.springframework.util.Assert;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import static java.nio.charset.StandardCharsets.UTF_8;

@Service
public class GradingPrograms {
    public static final String BENCHMARK_SLUG = "order-book-performance";
    private final ProblemBank bank;
    private final Map<String, Suite> privateCases;
    private final String orderBookHarness;

    record Suite(String functionName, List<Problem.Example> cases) {}
    public record Program(String source, List<String> answers, boolean benchmarkRequested) {}

    GradingPrograms(ProblemBank bank, ResourcePatternResolver resources) throws IOException {
        this.bank = bank;
        var mapper = JsonMapper.builder()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .build();
        var suites = new HashMap<String, Suite>();
        for (var file : resources.getResources("classpath*:grading/*.json")) {
            String slug = file.getFilename().replaceFirst("\\.json$", "");
            Suite suite = mapper.readValue(file.getContentAsByteArray(), Suite.class);
            Assert.notEmpty(suite.cases(), "Missing private examples for " + slug);
            Assert.isNull(suites.put(slug, suite), "Duplicate private suite " + slug);
        }
        privateCases = Map.copyOf(suites);
        orderBookHarness = resources.getResource("classpath:benchmarks/order-book-v1.cpp").getContentAsString(UTF_8);
    }

    public boolean isPublished(String slug) {
        return bank.find(slug).isPresent();
    }

    public Optional<Program> create(String slug, String source) {
        return create(slug, source, false);
    }

    // Capture the exact calls and matching answers together, even if a new
    // challenge revision is published while this submission waits in the queue.
    public Optional<Program> create(String slug, String source, boolean nativeBenchmarks) {
        return bank.find(slug).map(problem -> {
            var suite = privateCases.get(slug);
            if (suite == null || !problem.functionName().equals(suite.functionName())) {
                throw new IllegalStateException("No matching grading suite for " + slug);
            }
            var examples = Stream.concat(problem.cases().stream(), suite.cases().stream()).toList();
            var benchmark = nativeBenchmarks && BENCHMARK_SLUG.equals(slug);
            var inputs = new HashSet<String>();
            StringBuilder program = new StringBuilder("#include <iostream>\n#line 1 \"solution.cpp\"\n")
                    .append(source).append("\n#line 1 \"grading.cpp\"\n");
            if (benchmark) program.append(orderBookHarness).append('\n');
            program.append("int main() {\n");
            if (benchmark) program.append("  bool casesPassed = true;\n");
            for (var example : examples) {
                if (!inputs.add(example.input().replace(" ", ""))) {
                    throw new IllegalStateException("Duplicate examples for " + slug);
                }
                String args = example.input().replace('[', '{').replace(']', '}');
                if (benchmark) {
                    // Compare against an independent map without embedding the stored answers.
                    program.append("  { const auto output = ").append(problem.functionName()).append('(').append(args)
                            .append("); std::cout << output << '\\n'; casesPassed = casesPassed && output == qr_book_v1::baselineDepth(")
                            .append(args).append("); }\n");
                } else {
                    program.append("  std::cout << ").append(problem.functionName()).append('(')
                            .append(args).append(") << '\\n';\n");
                }
            }
            var answers = new ArrayList<>(examples.stream().map(Problem.Example::expected).toList());
            if (benchmark) {
                program.append("  qr_book_v1::run<OrderBook>(casesPassed);\n");
                answers.add("QR_ORDER_BOOK_V1_OK");
            }
            program.append("  return 0;\n}\n");
            return new Program(program.toString(), List.copyOf(answers), benchmark);
        });
    }
}
