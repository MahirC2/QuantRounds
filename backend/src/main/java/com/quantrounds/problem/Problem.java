package com.quantrounds.problem;

import java.util.List;

import org.springframework.util.Assert;

// The public detail contract deliberately has no grading data or executable test expressions.
record Problem(int position, String slug, String title, String summary, String topic,
               Difficulty difficulty, List<String> description, List<String> constraints,
               String hint, String starter, String reference, String explanation,
               String functionName, List<Example> cases) {

    enum Difficulty { Easy, Medium, Hard }

    record Example(String input, String expected) {
        Example {
            Assert.isTrue(input != null && !input.isBlank() && input.matches("[-0-9, \\[\\]]+"),
                    "Example arguments must be integers or arrays of integers");
            Assert.isTrue(expected != null && expected.matches("-?[0-9]+"), "Expected an integer answer");
        }
    }

    Problem {
        Assert.isTrue(position > 0, "Expected a positive position");
        Assert.isTrue(slug != null && slug.matches("[a-z0-9]+(-[a-z0-9]+)*"), "Invalid problem slug");
        Assert.hasText(title, "Missing title");
        Assert.hasText(summary, "Missing summary");
        Assert.hasText(topic, "Missing topic");
        Assert.notNull(difficulty, "Missing difficulty");
        Assert.notEmpty(description, "Missing description");
        description.forEach(line -> Assert.hasText(line, "Empty description paragraph"));
        Assert.notEmpty(constraints, "Missing constraints");
        constraints.forEach(line -> Assert.hasText(line, "Empty constraint"));
        Assert.hasText(hint, "Missing hint");
        Assert.hasText(starter, "Missing starter");
        Assert.hasText(reference, "Missing reference");
        Assert.hasText(explanation, "Missing explanation");
        Assert.isTrue(functionName != null && functionName.matches("[a-zA-Z_][a-zA-Z0-9_]*"),
                "Invalid function name");
        Assert.notEmpty(cases, "Missing public examples");
        Assert.noNullElements(cases, "Empty public example");
    }
}
