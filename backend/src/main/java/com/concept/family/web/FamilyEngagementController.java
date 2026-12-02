package com.concept.family.web;

import com.concept.family.app.DailyQuestService;
import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * The family store, streaks, badges, avatars and goals. See
 * {@link FamilyEngagementService}.
 *
 * <p>{@code /api/family/kid/**} is the child's side (a STUDENT session on a
 * family account); the rest is the parent's. The service refuses both on a
 * school's accounts.
 */
@RestController
@RequestMapping("/api/family")
public class FamilyEngagementController {

    private final FamilyEngagementService service;
    private final DailyQuestService daily;

    public FamilyEngagementController(FamilyEngagementService service, DailyQuestService daily) {
        this.service = service;
        this.daily = daily;
    }

    // ─── Child ──────────────────────────────────────────────────────────────

    @GetMapping("/kid/home")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> kidHome(Authentication auth) {
        // The home screen shows the child's daily quests too, in the same request.
        Map<String, Object> home = new LinkedHashMap<>(service.kidHome(auth));
        home.put("dailyQuests", daily.mine(auth));
        return ResponseEntity.ok(home);
    }

    @GetMapping("/kid/profile")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> kidProfile(Authentication auth) {
        return ResponseEntity.ok(service.kidProfile(auth));
    }

    @PutMapping("/kid/avatar")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> setAvatar(@RequestBody FamilyEngagementService.AvatarRequest body, Authentication auth) {
        return ResponseEntity.ok(service.setAvatar(body, auth));
    }

    @PutMapping("/kid/goal")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> setGoal(@RequestBody FamilyEngagementService.GoalRequest body, Authentication auth) {
        return ResponseEntity.ok(service.setGoal(body, auth));
    }

    @GetMapping("/kid/store")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> kidStore(Authentication auth) {
        return ResponseEntity.ok(service.kidStore(auth));
    }

    @PostMapping("/kid/wishes")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> addWish(@RequestBody FamilyEngagementService.WishRequest body, Authentication auth) {
        return ResponseEntity.ok(service.addWish(body, auth));
    }

    @PostMapping("/kid/store/{id}/buy")
    @PreAuthorize("hasRole('STUDENT')")
    public ResponseEntity<?> buy(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.buy(id, auth));
    }

    // ─── Parent ─────────────────────────────────────────────────────────────

    @GetMapping("/store")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> parentStore(@RequestParam("studentId") UUID studentId, Authentication auth) {
        return ResponseEntity.ok(service.parentStore(studentId, auth));
    }

    @PostMapping("/store")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> addItem(@RequestBody FamilyEngagementService.StoreItemRequest body, Authentication auth) {
        return ResponseEntity.ok(service.addItem(body, auth));
    }

    @PostMapping("/store/{id}/price")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> price(@PathVariable UUID id, @RequestBody FamilyEngagementService.PriceRequest body,
                                   Authentication auth) {
        return ResponseEntity.ok(service.price(id, body, auth));
    }

    @PostMapping("/store/{id}/decline")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> decline(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.decline(id, auth));
    }

    @PostMapping("/store/{id}/archive")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> archive(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.archive(id, auth));
    }

    @PostMapping("/store/{id}/given")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> given(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.markGiven(id, auth));
    }

    @GetMapping("/children/{id}/profile")
    @PreAuthorize("hasRole('PARENT')")
    public ResponseEntity<?> childProfile(@PathVariable UUID id, Authentication auth) {
        return ResponseEntity.ok(service.childProfileForParent(id, auth));
    }

    @ExceptionHandler(FamilyException.class)
    public ResponseEntity<?> handle(FamilyException e) {
        return ResponseEntity.status(e.status()).body(Map.of("error", e.getMessage()));
    }
}
