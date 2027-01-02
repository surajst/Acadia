package com.concept.access.web;

import com.concept.access.app.CustomRoleService;
import com.concept.access.domain.RoleReach;
import com.concept.tenant.TenantContext;
import com.concept.user.CurrentUserService;
import com.concept.user.User;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Settings → Roles &amp; permissions → a role the school made: its pages and its
 * people. Everything under /web/admin/roles is the Roles &amp; permissions page,
 * which only full admins have, so a member of a custom role can never reach it.
 */
@Controller
@PreAuthorize("hasRole('ADMIN')")
public class CustomRolesController {

    private static final String PREFIX = "level.";
    private static final String BASE = "/web/admin/roles/custom/";

    private final CustomRoleService customRoles;
    private final CurrentUserService currentUsers;
    private final TenantContext tenantContext;

    public CustomRolesController(CustomRoleService customRoles, CurrentUserService currentUsers,
                                 TenantContext tenantContext) {
        this.customRoles = customRoles;
        this.currentUsers = currentUsers;
        this.tenantContext = tenantContext;
    }

    @GetMapping(BASE + "{id}")
    public String role(Authentication authentication, @PathVariable("id") UUID id, Model model,
                       RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            CustomRoleService.RoleSummary role = customRoles.get(admin.getTenantId(), id);
            model.addAttribute("customRole", role);
            model.addAttribute("sections", customRoles.pages(admin.getTenantId(), id));
            model.addAttribute("candidates", customRoles.candidates(admin.getTenantId(), id, admin.getId()));
            model.addAttribute("customRoles", customRoles.list(admin.getTenantId()));
            model.addAttribute("wholeSchool", RoleReach.WHOLE_SCHOOL.name().equals(role.reach()));
            return "custom_role";
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:/web/admin/roles";
        }
    }

    @PostMapping("/web/admin/roles/custom/create")
    public String create(Authentication authentication, @RequestParam("name") String name,
                         @RequestParam(value = "reach", required = false) String reach, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            UUID id = customRoles.create(authentication, admin, name, reach);
            redirect.addFlashAttribute("saved", "Created. It starts with every page off: turn on what its people need.");
            return "redirect:" + BASE + id;
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:/web/admin/roles";
        }
    }

    @PostMapping(BASE + "{id}/pages")
    public String pages(Authentication authentication, @PathVariable("id") UUID id, HttpServletRequest request,
                        RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        Map<String, String> submitted = new HashMap<>();
        request.getParameterMap().forEach((name, values) -> {
            if (name.startsWith(PREFIX) && values.length > 0) {
                submitted.put(name.substring(PREFIX.length()), values[0]);
            }
        });
        return attempt(redirect, BASE + id, () -> {
            int changed = customRoles.savePages(authentication, admin, id, submitted);
            return changed == 0 ? "No changes." : "Saved " + changed + " change" + (changed == 1 ? "" : "s")
                    + ". They apply from each person's next page.";
        });
    }

    @PostMapping(BASE + "{id}/rename")
    public String rename(Authentication authentication, @PathVariable("id") UUID id,
                         @RequestParam("name") String name, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        return attempt(redirect, BASE + id, () -> {
            customRoles.rename(authentication, admin, id, name);
            return "Renamed.";
        });
    }

    @PostMapping(BASE + "{id}/delete")
    public String delete(Authentication authentication, @PathVariable("id") UUID id, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            customRoles.delete(authentication, admin, id);
            redirect.addFlashAttribute("saved", "Role deleted.");
            return "redirect:/web/admin/roles";
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + BASE + id;
        }
    }

    @PostMapping(BASE + "{id}/members/add")
    public String add(Authentication authentication, @PathVariable("id") UUID id,
                      @RequestParam(value = "userId", required = false) UUID userId, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        return attempt(redirect, BASE + id, () -> {
            if (userId == null) {
                throw new IllegalArgumentException("Choose someone to add.");
            }
            boolean cleared = customRoles.assign(authentication, admin, id, userId);
            return "Added. It applies from their next page."
                    + (cleared ? " Their own exceptions were cleared, as they were set for their old role." : "");
        });
    }

    @PostMapping(BASE + "{id}/members/invite")
    public String invite(Authentication authentication, @PathVariable("id") UUID id,
                         @RequestParam("fullName") String fullName, @RequestParam("email") String email,
                         RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            CustomRoleService.Invited invited = customRoles.invite(authentication, admin, id, fullName, email,
                    tenantContext.getAcademicYearId().orElse(null));
            redirect.addFlashAttribute("saved", invited.emailed()
                    ? "Invited " + fullName.trim() + ". Their sign-in details are on their way by email."
                    : "Invited " + fullName.trim() + ", but the email did not go. Give them their temporary password yourself.");
            // Shown once, as on the staff page: the admin has no other way to
            // recover it if the email never arrives.
            redirect.addFlashAttribute("temporaryPassword", invited.temporaryPassword());
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:" + BASE + id;
    }

    @PostMapping(BASE + "{id}/members/{userId}/remove")
    public String remove(Authentication authentication, @PathVariable("id") UUID id,
                         @PathVariable("userId") UUID userId, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        return attempt(redirect, BASE + id, () -> {
            boolean cleared = customRoles.remove(authentication, admin, userId);
            return "Moved out. It applies from their next page."
                    + (cleared ? " Their own exceptions were cleared too." : "");
        });
    }

    private interface Step {
        String run();
    }

    private static String attempt(RedirectAttributes redirect, String back, Step step) {
        try {
            redirect.addFlashAttribute("saved", step.run());
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:" + back;
    }
}
