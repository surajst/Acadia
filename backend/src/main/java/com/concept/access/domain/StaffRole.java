package com.concept.access.domain;

import java.util.Optional;

/**
 * The people who work in the staff portal.
 *
 * <p>The domain's own names rather than {@code com.concept.user.UserRole}, so
 * the menu rules can be read and tested without the user module. Parents,
 * students and drivers never see the portal's sidebar, so they have no value
 * here; {@link #from} answers empty for them.
 */
public enum StaffRole {
    ADMIN,
    PRINCIPAL,
    TEACHER;

    /** The staff role for a stored role name, or empty when the name is not a staff role. */
    public static Optional<StaffRole> from(String roleName) {
        if (roleName == null) {
            return Optional.empty();
        }
        for (StaffRole role : values()) {
            if (role.name().equals(roleName)) {
                return Optional.of(role);
            }
        }
        return Optional.empty();
    }
}
