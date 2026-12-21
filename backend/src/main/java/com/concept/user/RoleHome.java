package com.concept.user;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;

import java.util.Collection;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Where each role lands when it has nowhere more specific to go.
 *
 * <p>One place for this because two callers need the same answer: the login
 * success handler, and "/" for someone who is already signed in. "/" used to
 * render the login page for everybody, so the error page's "Return to
 * dashboard" button looked exactly like being logged out.
 */
public final class RoleHome {

    private RoleHome() {
    }

    /** The landing page for these authorities, or {@code null} for none of the known roles. */
    public static String forAuthorities(Collection<? extends GrantedAuthority> authorities) {
        Set<String> roles = authorities.stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        if (roles.contains("ROLE_ADMIN") || roles.contains("ROLE_PRINCIPAL")) {
            return "/web/admin/dashboard";
        }
        if (roles.contains("ROLE_TEACHER")) {
            return "/web/teacher/dashboard";
        }
        if (roles.contains("ROLE_PARENT")) {
            return "/web/parent/dashboard";
        }
        if (roles.contains("ROLE_STUDENT")) {
            return "/web/student/portal";
        }
        return null;
    }

    /** The landing page for a signed-in user, or {@code null} when nobody is signed in. */
    public static String forAuthentication(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || authentication instanceof org.springframework.security.authentication.AnonymousAuthenticationToken) {
            return null;
        }
        return forAuthorities(authentication.getAuthorities());
    }
}
