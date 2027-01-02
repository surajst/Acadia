package com.concept.access.web;

import com.concept.access.app.AccessPolicyService;
import com.concept.user.CurrentUserService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Enforces each school's Roles &amp; permissions on the server.
 *
 * <p>Hiding a menu item is not access control: anyone who types the address, or
 * whose app still calls the API, would get in. So every request to a page or
 * API an item covers is checked here: off refuses it, view only refuses
 * anything that is not a read. For a custom role that reaches the whole school,
 * everything its pages do not cover is refused too, apart from the
 * {@link com.concept.access.domain.StaffEssentials essentials}.
 *
 * <p>It is a servlet filter, not a Spring MVC interceptor, so it sees every
 * request -- including the metrics endpoints, which an interceptor never
 * does. It runs after Spring Security and can only refuse: a request the
 * security rules already refused never gets here.
 */
public class FeatureGuard extends OncePerRequestFilter {

    private final AccessPolicyService policies;
    private final CurrentUserService currentUsers;

    public FeatureGuard(AccessPolicyService policies, CurrentUserService currentUsers) {
        this.policies = policies;
        this.currentUsers = currentUsers;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken)) {
            String path = request.getRequestURI().substring(request.getContextPath().length());
            boolean allowed = currentUsers.getCurrentUser(authentication)
                    .map(user -> policies.permits(user, path, request.getMethod()))
                    .orElse(true);
            if (!allowed) {
                response.sendError(HttpServletResponse.SC_FORBIDDEN,
                        "Your school's admin has not given your role access to this.");
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
