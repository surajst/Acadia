package com.concept.demoschool.web;

import com.concept.demoschool.app.DemoSchoolBootstrap;
import com.concept.demoschool.app.DemoSchoolService;
import com.concept.user.CurrentUserService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;

import java.util.UUID;

/**
 * "Reset demo data" in the demo school's admin console: everything goes back to
 * how the demo starts, so one meeting's changes are not in the next one.
 *
 * <p>Only an admin signed in to the demo school can reach it; for
 * anyone in a real school it is a 403 before anything else happens. Their own
 * account is rebuilt too, so they are signed out and sign in again.
 */
@Controller
@PreAuthorize("hasRole('ADMIN')")
public class DemoSchoolController {

    private final DemoSchoolService demoSchool;
    private final DemoSchoolBootstrap bootstrap;
    private final CurrentUserService currentUserService;

    public DemoSchoolController(DemoSchoolService demoSchool, DemoSchoolBootstrap bootstrap,
                                CurrentUserService currentUserService) {
        this.demoSchool = demoSchool;
        this.bootstrap = bootstrap;
        this.currentUserService = currentUserService;
    }

    @PostMapping("/web/admin/demo/reset")
    public String reset(Authentication authentication, HttpServletRequest request) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        if (!demoSchool.isDemo(tenantId) || bootstrap.password().isBlank()) {
            throw new org.springframework.security.access.AccessDeniedException("Only the demo school can be reset");
        }
        demoSchool.reset(bootstrap.password());
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return "redirect:/login?demoReset";
    }
}
