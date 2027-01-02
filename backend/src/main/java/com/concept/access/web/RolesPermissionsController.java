package com.concept.access.web;

import com.concept.access.app.AccessPolicyService;
import com.concept.access.domain.StaffRole;
import com.concept.user.CurrentUserService;
import com.concept.user.User;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.HashMap;
import java.util.Map;

/**
 * Settings → Roles &amp; permissions: the admin's grid of what each role may use.
 */
@Controller
@PreAuthorize("hasRole('ADMIN')")
public class RolesPermissionsController {

    private static final String PREFIX = "level.";

    private final AccessPolicyService policies;
    private final com.concept.access.app.CustomRoleService customRoles;
    private final CurrentUserService currentUsers;

    public RolesPermissionsController(AccessPolicyService policies,
                                      com.concept.access.app.CustomRoleService customRoles,
                                      CurrentUserService currentUsers) {
        this.policies = policies;
        this.customRoles = customRoles;
        this.currentUsers = currentUsers;
    }

    @GetMapping("/web/admin/roles")
    public String roles(Authentication authentication,
                        @RequestParam(value = "role", required = false) String roleName, Model model) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        StaffRole role = StaffRole.from(roleName)
                .filter(AccessPolicyService.EDITABLE_ROLES::contains)
                .orElse(StaffRole.PRINCIPAL);
        model.addAttribute("sections", policies.grid(admin.getTenantId(), role));
        model.addAttribute("roles", AccessPolicyService.EDITABLE_ROLES);
        model.addAttribute("role", role.name());
        model.addAttribute("customRoles", customRoles.list(admin.getTenantId()));
        return "roles_permissions";
    }

    /**
     * Saves one role's column. Each select is named {@code level.<FEATURE>}; the
     * role comes from its own field so one submit never touches another role.
     */
    @PostMapping("/web/admin/roles/save")
    public String save(Authentication authentication, @RequestParam("role") String roleName,
                       HttpServletRequest request, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        StaffRole role = StaffRole.from(roleName).orElse(null);
        if (role == null || !AccessPolicyService.EDITABLE_ROLES.contains(role)) {
            redirect.addFlashAttribute("error", "Admins always have full access.");
            return "redirect:/web/admin/roles";
        }
        Map<String, String> submitted = new HashMap<>();
        request.getParameterMap().forEach((name, values) -> {
            if (name.startsWith(PREFIX) && values.length > 0) {
                submitted.put(name.substring(PREFIX.length()), values[0]);
            }
        });
        int changed = policies.saveRole(authentication, admin, role, submitted);
        redirect.addFlashAttribute("saved", changed == 0
                ? "No changes for " + role.name().toLowerCase() + "s."
                : "Saved " + changed + " change" + (changed == 1 ? "" : "s") + " for "
                        + role.name().toLowerCase() + "s. They apply from their next page.");
        return "redirect:/web/admin/roles?role=" + role.name();
    }
}
