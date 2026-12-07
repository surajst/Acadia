package com.concept.family.web;

import com.concept.family.app.DailyQuestService;
import com.concept.family.app.FamilyException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/** Daily quests: see {@link DailyQuestService}. */
@RestController
@RequestMapping("/api/family")
public class DailyQuestController {

    private final DailyQuestService service;

    public DailyQuestController(DailyQuestService service) {
        this.service = service;
    }

    // Parent

    @PostMapping("/daily-quests")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> create(@RequestBody DailyQuestService.CreateRequest req, Authentication auth) {
        return ResponseEntity.ok(service.create(req, auth));
    }

    @GetMapping("/daily-quests")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> forChild(@RequestParam UUID studentId, Authentication auth) {
        return ResponseEntity.ok(service.forChild(studentId, auth));
    }

    @PostMapping("/daily-quests/{id}/edit")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> edit(@PathVariable UUID id, @RequestBody DailyQuestService.EditRequest req, Authentication auth) {
        return ResponseEntity.ok(service.edit(id, req, auth));
    }

    @PostMapping("/daily-quests/{id}/stop")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> stop(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.stop(id, auth));
    }

    @PostMapping("/daily-quests/days/{dayId}/review")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> review(@PathVariable UUID dayId, @RequestBody DailyQuestService.Review req, Authentication auth) {
        return ResponseEntity.ok(service.review(dayId, req, auth));
    }

    // Child

    @GetMapping("/kid/daily-quests")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> mine(Authentication auth) {
        return ResponseEntity.ok(service.mine(auth));
    }

    @PostMapping("/kid/daily-quests/{id}/done")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> tick(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.tickToday(id, auth));
    }

    @PostMapping("/kid/daily-quests/{id}/skip")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> skip(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.skipToday(id, auth));
    }

    @ExceptionHandler(FamilyException.class)
    public ResponseEntity<?> handle(FamilyException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
