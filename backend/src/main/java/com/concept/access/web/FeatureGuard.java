package com.concept.access.web;

import com.concept.access.app.AccessPolicyService;
import com.concept.user.CurrentUserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Enforces each school's Roles &amp; permissions on the server.
 *
 * <p>Hiding a menu item is not access control: anyone who types the address, or
 * whose app still calls the API, would get in. So every request to a page or
 * API an item covers is checked here: off refuses it, view only refuses
 * anything that is not a read.
 *
 * <p>It runs after Spring Security, and can only refuse: a request the security
 * rules already refused never gets here, and one no menu item covers passes
 * straight through to be decided as it always was.
 */
@Component
public class FeatureGuard implements HandlerInterceptor {

    private final AccessPolicyService policies;
    private final CurrentUserService currentUsers;

    public FeatureGuard(AccessPolicyService policies, CurrentUserService currentUsers) {
        this.policies = policies;
        this.currentUsers = currentUsers;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return true;
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        boolean allowed = currentUsers.getCurrentUser(authentication)
                .map(user -> policies.permits(user, path, request.getMethod()))
                .orElse(true);
        if (!allowed) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                    "Your school's admin has not given your role access to this.");
            return false;
        }
        return true;
    }
}
