package com.concept.access.web;

import com.concept.access.app.CustomRoleService;
import com.concept.access.app.PersonalAccessService;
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
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Settings → Roles &amp; permissions → People: one person's exceptions to their
 * role. Under /web/admin/roles, so only full admins reach it.
 */
@Controller
@PreAuthorize("hasRole('ADMIN')")
public class PersonalAccessController {

    private static final String PREFIX = "level.";
    private static final String BASE = "/web/admin/roles/people";

    private final PersonalAccessService personal;
    private final CustomRoleService customRoles;
    private final CurrentUserService currentUsers;

    public PersonalAccessController(PersonalAccessService personal, CustomRoleService customRoles,
                                    CurrentUserService currentUsers) {
        this.personal = personal;
        this.customRoles = customRoles;
        this.currentUsers = currentUsers;
    }

    @GetMapping(BASE)
    public String people(Authentication authentication, Model model) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        model.addAttribute("people", personal.people(admin.getTenantId()));
        model.addAttribute("customRoles", customRoles.list(admin.getTenantId()));
        return "people_access";
    }

    @GetMapping(BASE + "/{userId}")
    public String person(Authentication authentication, @PathVariable("userId") UUID userId, Model model,
                         RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        try {
            model.addAttribute("person", personal.person(admin.getTenantId(), userId));
            model.addAttribute("sections", personal.pages(admin.getTenantId(), userId));
            model.addAttribute("customRoles", customRoles.list(admin.getTenantId()));
            return "person_access";
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + BASE;
        }
    }

    @PostMapping(BASE + "/{userId}/save")
    public String save(Authentication authentication, @PathVariable("userId") UUID userId,
                       HttpServletRequest request, RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        Map<String, String> submitted = new HashMap<>();
        request.getParameterMap().forEach((name, values) -> {
            if (name.startsWith(PREFIX) && values.length > 0) {
                submitted.put(name.substring(PREFIX.length()), values[0]);
            }
        });
        return saveAndReturn(authentication, admin, userId, submitted, redirect);
    }

    @PostMapping(BASE + "/{userId}/clear")
    public String clear(Authentication authentication, @PathVariable("userId") UUID userId,
                        RedirectAttributes redirect) {
        User admin = currentUsers.getCurrentUser(authentication).orElseThrow();
        return saveAndReturn(authentication, admin, userId, Map.of(), redirect);
    }

    private String saveAndReturn(Authentication authentication, User admin, UUID userId,
                                 Map<String, String> submitted, RedirectAttributes redirect) {
        try {
            int changed = personal.save(authentication, admin, userId, submitted);
            redirect.addFlashAttribute("saved", changed == 0 ? "No changes."
                    : "Saved " + changed + " change" + (changed == 1 ? "" : "s") + ". They apply from their next page.");
            return "redirect:" + BASE + "/" + userId;
        } catch (IllegalArgumentException e) {
            redirect.addFlashAttribute("error", e.getMessage());
            return "redirect:" + BASE;
        }
    }
}
