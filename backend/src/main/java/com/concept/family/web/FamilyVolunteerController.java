package com.concept.family.web;

import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyVolunteerService;
import org.springframework.http.MediaType;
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
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

/** Volunteer tasks: see {@link FamilyVolunteerService}. */
@RestController
@RequestMapping("/api/family")
public class FamilyVolunteerController {

    private final FamilyVolunteerService service;

    public FamilyVolunteerController(FamilyVolunteerService service) {
        this.service = service;
    }

    @PostMapping(value = "/kid/volunteer", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> submit(@RequestParam("title") String title,
                                    @RequestParam(value = "note", required = false) String note,
                                    @RequestParam(value = "emoji", required = false) String emoji,
                                    @RequestParam(value = "photo", required = false) MultipartFile photo,
                                    Authentication auth) throws IOException {
        byte[] bytes = photo == null || photo.isEmpty() ? null : photo.getBytes();
        return ResponseEntity.ok(service.submit(title, note, emoji, bytes, auth));
    }

    @GetMapping("/kid/volunteer")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> mine(Authentication auth) {
        return ResponseEntity.ok(service.mine(auth));
    }

    @GetMapping("/volunteer")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> forChild(@RequestParam("studentId") UUID studentId, Authentication auth) {
        return ResponseEntity.ok(service.forChild(studentId, auth));
    }

    @PostMapping("/volunteer/{id}/review")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> review(@PathVariable UUID id, @RequestBody FamilyVolunteerService.Review body,
                                    Authentication auth) {
        return ResponseEntity.ok(service.review(id, body, auth));
    }

    @ExceptionHandler(FamilyException.class)
    public ResponseEntity<?> handle(FamilyException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
