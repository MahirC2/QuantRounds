package com.quantrounds.health;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {

    private final String serviceName;

    HealthController(@Value("${spring.application.name}") String serviceName) {
        this.serviceName = serviceName;
    }

    @GetMapping("/api/health")
    ResponseEntity<Health> health() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new Health("UP", serviceName));
    }

    record Health(String status, String service) {}
}
