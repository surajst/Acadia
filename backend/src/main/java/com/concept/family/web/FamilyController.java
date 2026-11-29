package com.concept.family.web;

import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/**
 * Family accounts, for parents using ACADIA without a school. See
 * {@link FamilyService} for how a family fits beside the schools.
 *
 * <p>Sign-up is public (and rate-limited per IP); everything else needs a
 * family parent's session, except handing the phone back, which is the child's
 * session plus the parent's PIN. The service refuses all of it for a school's
 * accounts, whatever the role.
 */
@RestController
@RequestMapping("/api/family")
public class FamilyController {

    private final FamilyService familyService;

    public FamilyController(FamilyService familyService) {
        this.familyService = familyService;
    }

    @PostMapping("/signup")
    public ResponseEntity<?> signup(@RequestBody FamilyService.SignupRequest request) {
        return ResponseEntity.ok(familyService.signup(request));
    }

    @GetMapping("/children")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> children(Authentication authentication) {
        return ResponseEntity.ok(familyService.children(authentication));
    }

    @PostMapping("/children")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> addChild(@RequestBody FamilyService.ChildRequest request, Authentication authentication) {
        return ResponseEntity.ok(familyService.addChild(request, authentication));
    }

    @PutMapping("/children/{id}")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> updateChild(@PathVariable UUID id, @RequestBody FamilyService.ChildUpdate request,
                                         Authentication authentication) {
        return ResponseEntity.ok(familyService.updateChild(id, request, authentication));
    }

    @DeleteMapping("/children/{id}")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> removeChild(@PathVariable UUID id, Authentication authentication) {
        familyService.removeChild(id, authentication);
        return ResponseEntity.ok(Map.of("status", "removed"));
    }

    /** The parent opens a child's profile on this phone. */
    @PostMapping("/children/{id}/session")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> childSession(@PathVariable UUID id, Authentication authentication) {
        return ResponseEntity.ok(familyService.childSession(id, authentication));
    }

    /** A child's profile hands the phone back to the parent, with the parent's PIN. */
    @PostMapping("/parent-session")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> parentSession(@RequestBody FamilyService.PinCheck request, Authentication authentication) {
        return ResponseEntity.ok(familyService.parentSession(request, authentication));
    }

    @PutMapping("/pin")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> changePin(@RequestBody FamilyService.PinChange request, Authentication authentication) {
        familyService.changePin(request, authentication);
        return ResponseEntity.ok(Map.of("status", "updated"));
    }

    @ExceptionHandler(FamilyException.class)
    public ResponseEntity<?> handle(FamilyException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
