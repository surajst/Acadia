package com.concept.family.web;

import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyInsightsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/** The parent's inbox and each child's interests: see {@link FamilyInsightsService}. */
@RestController
@RequestMapping("/api/family")
public class FamilyInsightsController {

    private final FamilyInsightsService service;

    public FamilyInsightsController(FamilyInsightsService service) {
        this.service = service;
    }

    @GetMapping("/inbox")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> inbox(Authentication auth) {
        return ResponseEntity.ok(service.inbox(auth));
    }

    @GetMapping("/children/{id}/interests")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> interests(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.interests(id, auth));
    }

    @ExceptionHandler(FamilyException.class)
    public ResponseEntity<?> handle(FamilyException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
