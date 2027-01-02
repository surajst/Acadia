package com.concept.access.domain;

/**
 * How far a custom role reaches: the whole school, or only the classes its
 * members teach.
 *
 * <p>Reach is not a setting layered on top of an account: it decides which kind
 * of account the role is built on. A role that reaches the whole school is
 * built on admin accounts and starts closed: it opens only what the admin ticks.
 * A role that reaches only its own classes is built on teacher accounts, so the
 * per-class checks every teacher page already makes keep doing that job.
 */
public enum RoleReach {
    WHOLE_SCHOOL(StaffRole.ADMIN, "Whole school"),
    OWN_CLASSES(StaffRole.TEACHER, "Own classes");

    private final StaffRole base;
    private final String label;

    RoleReach(StaffRole base, String label) {
        this.base = base;
        this.label = label;
    }

    /** The kind of account a member of such a role has. */
    public StaffRole base() {
        return base;
    }

    public String label() {
        return label;
    }

    public static java.util.Optional<RoleReach> fromName(String name) {
        for (RoleReach reach : values()) {
            if (reach.name().equals(name)) {
                return java.util.Optional.of(reach);
            }
        }
        return java.util.Optional.empty();
    }
}
