package com.quantrounds.problem;

import java.io.IOException;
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

@Service
public class GradingPrograms {
    private final ProblemBank bank;
    private final Map<String, Suite> privateCases;

    record Suite(String functionName, List<Problem.Example> cases) {}
    public record Program(String source, List<String> answers) {}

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
    }

    // Capture the exact calls and matching answers together, even if a new
    // challenge revision is published while this submission waits in the queue.
    public Optional<Program> create(String slug, String source) {
        return bank.find(slug).map(problem -> {
            var suite = privateCases.get(slug);
            if (suite == null || !problem.functionName().equals(suite.functionName())) {
                throw new IllegalStateException("No matching grading suite for " + slug);
            }
            var examples = Stream.concat(problem.cases().stream(), suite.cases().stream()).toList();
            var inputs = new HashSet<String>();
            StringBuilder program = new StringBuilder("#include <iostream>\n#line 1 \"solution.cpp\"\n")
                    .append(source).append("\n#line 1 \"grading.cpp\"\nint main() {\n");
            for (var example : examples) {
                if (!inputs.add(example.input().replace(" ", ""))) {
                    throw new IllegalStateException("Duplicate examples for " + slug);
                }
                program.append("  std::cout << ").append(problem.functionName()).append('(')
                        .append(example.input().replace('[', '{').replace(']', '}')).append(") << '\\n';\n");
            }
            program.append("  return 0;\n}\n");
            return new Program(program.toString(), examples.stream().map(Problem.Example::expected).toList());
        });
    }
}
