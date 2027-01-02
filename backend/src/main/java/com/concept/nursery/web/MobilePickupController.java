package com.concept.nursery.web;

import com.concept.nursery.app.PickupService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Whether a parent's nursery child is in school today, and who collected them. */
@RestController
public class MobilePickupController {

    private final PickupService pickups;

    public MobilePickupController(PickupService pickups) {
        this.pickups = pickups;
    }

    @GetMapping("/api/mobile/parent/pickup-today")
    public PickupService.ParentToday today(Authentication authentication,
                                           @RequestParam(value = "studentId", required = false) UUID studentId) {
        return pickups.forParent(authentication, studentId);
    }
}
