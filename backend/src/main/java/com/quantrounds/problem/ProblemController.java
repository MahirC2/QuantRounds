package com.quantrounds.problem;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/problems")
class ProblemController {

    private final ProblemBank bank;

    ProblemController(ProblemBank bank) {
        this.bank = bank;
    }

    @GetMapping
    List<ProblemBank.Summary> list() {
        return bank.published();
    }

    @GetMapping("/{slug}")
    ResponseEntity<Problem> detail(@PathVariable String slug) {
        return ResponseEntity.of(bank.find(slug));
    }
}
