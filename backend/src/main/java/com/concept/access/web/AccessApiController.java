package com.concept.access.web;

import com.concept.access.app.AccessPolicyService;
import com.concept.user.CurrentUserService;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the signed-in person may use, for the app.
 *
 * <p>The app's home screen and wheel show a teacher's destinations; after an
 * admin turns one off in Roles &amp; permissions, the server refuses it, and the
 * app has to know so it can leave it out instead of showing an error there.
 */
@RestController
public class AccessApiController {

    private final AccessPolicyService policies;
    private final CurrentUserService currentUsers;

    public AccessApiController(AccessPolicyService policies, CurrentUserService currentUsers) {
        this.policies = policies;
        this.currentUsers = currentUsers;
    }

    /** {@code {"features": {"MESSAGES": "NONE", ...}}}; empty features for non-staff. */
    @GetMapping("/api/mobile/user/access")
    public Map<String, Object> access(Authentication authentication) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("features", currentUsers.getCurrentUser(authentication)
                .map(policies::levelsFor)
                .orElse(Map.of()));
        return body;
    }
}
