package com.concept.tenup.web;

import com.concept.tenup.app.TenupException;
import com.concept.tenup.app.TenupPracticeService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/**
 * TenUp practice for the mobile student app: which syllabus topics have it, and the address that
 * opens one (a fresh signed note each time). Students only (SecurityConfig: /api/mobile/student/**).
 */
@RestController
@RequestMapping("/api/mobile/student/tenup")
public class MobileTenupController {

    private final TenupPracticeService service;

    public MobileTenupController(TenupPracticeService service) {
        this.service = service;
    }

    @GetMapping("/topics")
    public ResponseEntity<?> topics(Authentication authentication) {
        return ResponseEntity.ok(service.practiceTopics(authentication));
    }

    public static class LaunchRequest {
        public UUID topicId;
    }

    @PostMapping("/launch")
    public ResponseEntity<?> launch(@RequestBody LaunchRequest request, Authentication authentication) {
        if (request == null || request.topicId == null) throw TenupException.badRequest("topicId is required");
        return ResponseEntity.ok(service.launch(authentication, request.topicId));
    }

    @ExceptionHandler(TenupException.class)
    public ResponseEntity<Map<String, String>> refused(TenupException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
