package com.concept.access.domain;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * A role a school makes for itself -- "Accountant", "Front office", "Sports
 * coach" -- with its own choice of pages.
 *
 * <p>It starts with nothing. The admin turns on each page its members need,
 * at view only or full, and everything else stays off.
 *
 * <p>Some pages can never go into a custom role, because having them is the
 * same as being a full admin: adding staff and their logins, importing them in
 * bulk, the setup wizard, and this roles screen. A school that wants someone to
 * have those makes them a full admin, which is a decision it can see.
 */
public final class CustomRole {

    /** Pages that carry an admin's power over accounts, so only a full admin has them. */
    public static final Set<Feature> ADMIN_ONLY = Set.of(
            Feature.SCHOOL_MANAGEMENT, Feature.IMPORT_EXPORT, Feature.SETUP_WIZARD, Feature.ROLES_PERMISSIONS);

    public static final int MAX_NAME_LENGTH = 60;

    private final UUID id;
    private final String name;
    private final RoleReach reach;
    private final Map<Feature, AccessLevel> grants;

    public CustomRole(UUID id, String name, RoleReach reach, Map<Feature, AccessLevel> grants) {
        if (reach == null) {
            throw new IllegalArgumentException("A role needs a reach.");
        }
        this.id = id;
        this.name = cleanName(name);
        this.reach = reach;
        Map<Feature, AccessLevel> kept = new EnumMap<>(Feature.class);
        // A grant the role cannot hold -- stored by an older version, or sent by
        // a hand-edited form -- is dropped, never honoured.
        grants.forEach((feature, level) -> {
            if (feature != null && level != null && level != AccessLevel.NONE && isGrantable(reach, feature)) {
                kept.put(feature, level);
            }
        });
        this.grants = Collections.unmodifiableMap(kept);
    }

    /** The name, tidied; refused when empty or too long. */
    public static String cleanName(String name) {
        String cleaned = name == null ? "" : name.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Give the role a name.");
        }
        if (cleaned.length() > MAX_NAME_LENGTH) {
            throw new IllegalArgumentException("Keep the role's name under " + MAX_NAME_LENGTH + " characters.");
        }
        return cleaned;
    }

    /** Whether a page can be turned on in a role with this reach. */
    public static boolean isGrantable(RoleReach reach, Feature feature) {
        return feature.path().isPresent()
                && !feature.alwaysOn()
                && !ADMIN_ONLY.contains(feature)
                && feature.includedFor(reach.base());
    }

    /** Every page a role with this reach can be given, in menu order. */
    public static List<Feature> grantable(RoleReach reach) {
        return java.util.Arrays.stream(Feature.values()).filter(f -> isGrantable(reach, f)).toList();
    }

    public UUID id() {
        return id;
    }

    public String name() {
        return name;
    }

    public RoleReach reach() {
        return reach;
    }

    /** What the admin turned on. A page not here is off. */
    public Map<Feature, AccessLevel> grants() {
        return grants;
    }

    public AccessLevel levelFor(Feature feature) {
        return grants.getOrDefault(feature, AccessLevel.NONE);
    }
}
