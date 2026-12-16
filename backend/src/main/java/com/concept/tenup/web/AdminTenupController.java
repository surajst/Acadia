package com.concept.tenup.web;

import com.concept.tenant.TenantContext;
import com.concept.tenup.app.TenupException;
import com.concept.tenup.app.TenupPracticeService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/**
 * School admins say which TenUp chapter a syllabus topic is, when matching by name gets it wrong
 * (docs/integrations/acadia-tenup.md, section 3). ADMIN only (SecurityConfig: /api/admin/**).
 */
@RestController
@RequestMapping("/api/admin/tenup")
public class AdminTenupController {

    private final TenupPracticeService service;
    private final TenantContext tenantContext;

    public AdminTenupController(TenupPracticeService service, TenantContext tenantContext) {
        this.service = service;
        this.tenantContext = tenantContext;
    }

    public static class ChapterRequest {
        public String tenupChapter;
    }

    @PutMapping("/topics/{id}")
    public ResponseEntity<?> setChapter(@PathVariable UUID id, @RequestBody ChapterRequest request) {
        return ResponseEntity.ok(service.setTopicChapter(tenantContext.getTenantId().orElse(null), id,
                request == null ? null : request.tenupChapter));
    }

    @ExceptionHandler(TenupException.class)
    public ResponseEntity<Map<String, String>> refused(TenupException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
