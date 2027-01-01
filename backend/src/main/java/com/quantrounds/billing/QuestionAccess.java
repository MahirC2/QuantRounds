package com.quantrounds.billing;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

@Service
public class QuestionAccess {
    private record FreeQuestions(Set<String> development, Set<String> trading) {}

    private final FreeQuestions free;
    private final BillingService billing;

    QuestionAccess(BillingService billing) throws IOException {
        this.billing = billing;
        try (var input = new ClassPathResource("free-questions.json").getInputStream()) {
            free = new JsonMapper().readValue(input, FreeQuestions.class);
        }
    }

    public boolean canOpenDevelopment(String slug, UUID account) {
        return free.development().contains(slug) || billing.canAccessPro(account);
    }

    public boolean canOpenTrading(String id, UUID account) {
        return free.trading().contains(id) || billing.canAccessPro(account);
    }
}
