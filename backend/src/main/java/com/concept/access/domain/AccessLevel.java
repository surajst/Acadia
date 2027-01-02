package com.concept.access.domain;

/**
 * How much of one menu item a role gets.
 *
 * <p>VIEW means reading only: the pages open, but anything that changes data
 * (a form submit, a save) is refused. Reading is a GET, HEAD or OPTIONS
 * request; everything else is a change.
 */
public enum AccessLevel {
    NONE("Off"),
    VIEW("View only"),
    FULL("Full access");

    private final String label;

    AccessLevel(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    public boolean atLeast(AccessLevel other) {
        return ordinal() >= other.ordinal();
    }

    /** Whether a request with this HTTP method may go ahead at this level. */
    public boolean permits(String httpMethod) {
        if (this == NONE) {
            return false;
        }
        return this == FULL || isRead(httpMethod);
    }

    static boolean isRead(String httpMethod) {
        return "GET".equalsIgnoreCase(httpMethod) || "HEAD".equalsIgnoreCase(httpMethod)
                || "OPTIONS".equalsIgnoreCase(httpMethod);
    }

    public static java.util.Optional<AccessLevel> fromName(String name) {
        for (AccessLevel level : values()) {
            if (level.name().equals(name)) {
                return java.util.Optional.of(level);
            }
        }
        return java.util.Optional.empty();
    }
}
