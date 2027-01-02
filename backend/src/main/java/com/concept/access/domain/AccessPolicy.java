package com.concept.access.domain;

import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.Optional;

/**
 * One school's choices about what each role may use.
 *
 * <p>Every role starts with exactly what it has always had. An admin can lower
 * an item for a role -- to view only, or off -- but never raise it above that
 * starting point: what a role may do at all is still decided by the code's
 * security rules, and a setting that promised more than the server allows would
 * show a page that then refuses you. Custom roles, which start from nothing
 * and are built up, get a policy of their own: {@link #forCustomRole}.
 *
 * <p>Fixed rules, whatever is stored:
 * <ul>
 *   <li>Admins always have everything. The school's admin is who fixes a wrong
 *       setting, so no setting can take that away.</li>
 *   <li>Items that are {@link Feature#alwaysOn() always on} stay on.</li>
 *   <li>An item the school type has no use for (a pre-school's syllabus) is off.</li>
 * </ul>
 */
public final class AccessPolicy {

    /** No choices made: every role has what it always had. */
    public static final AccessPolicy DEFAULT = new AccessPolicy(Map.of());

    private final Map<StaffRole, Map<Feature, AccessLevel>> limits;
    /** Set when this is the policy of one custom role's members. */
    private final CustomRole custom;
    /** One person's exceptions to their role, when this is one person's policy. */
    private final Map<Feature, AccessLevel> personal;

    private AccessPolicy(Map<StaffRole, Map<Feature, AccessLevel>> limits) {
        this(limits, null, Map.of());
    }

    private AccessPolicy(CustomRole custom) {
        this(Map.of(), custom, Map.of());
    }

    private AccessPolicy(Map<StaffRole, Map<Feature, AccessLevel>> limits, CustomRole custom,
                         Map<Feature, AccessLevel> personal) {
        this.limits = limits;
        this.custom = custom;
        this.personal = personal;
    }

    /**
     * This policy for one person, with their own exceptions on top: a teacher
     * who keeps Messages when teachers have it off, or an accountant who also
     * gets the timetable.
     *
     * <p>An exception can set a page to any level, above or below the role's,
     * but only a page the person could be given at all: one their kind of
     * account has, and never an admin-only page. Full admins get none -- they
     * already have everything. Exceptions that break this are dropped.
     */
    public AccessPolicy withPersonal(StaffRole role, Map<Feature, AccessLevel> choices) {
        Map<Feature, AccessLevel> kept = new EnumMap<>(Feature.class);
        choices.forEach((feature, level) -> {
            if (feature != null && level != null && canBeSetForPerson(role, feature)) {
                kept.put(feature, level);
            }
        });
        return new AccessPolicy(limits, custom, Collections.unmodifiableMap(kept));
    }

    /** Whether a page can carry a personal exception for someone under this policy. */
    public boolean canBeSetForPerson(StaffRole role, Feature feature) {
        return custom != null ? CustomRole.isGrantable(custom.reach(), feature) : isEditable(role, feature);
    }

    /** This person's exception for a page, or empty where they follow their role. */
    public Optional<AccessLevel> personalChoice(Feature feature) {
        return Optional.ofNullable(personal.get(feature));
    }

    /** The same policy without any personal exceptions: what the person's role gives them. */
    public AccessPolicy withoutPersonal() {
        return personal.isEmpty() ? this : new AccessPolicy(limits, custom, Map.of());
    }

    /**
     * The policy for the members of a custom role: only the pages it was given,
     * at the level it was given them, plus {@link StaffEssentials}. A role that
     * reaches the whole school is closed to everything else.
     */
    public static AccessPolicy forCustomRole(CustomRole role) {
        return new AccessPolicy(role);
    }

    public java.util.Optional<CustomRole> customRole() {
        return java.util.Optional.ofNullable(custom);
    }

    /**
     * A policy from stored choices. Choices that break the fixed rules -- a row
     * written by an older version, or by hand -- are ignored, not refused, so a
     * bad row can never stop a school from signing in.
     */
    public static AccessPolicy of(Map<StaffRole, Map<Feature, AccessLevel>> stored) {
        Map<StaffRole, Map<Feature, AccessLevel>> copy = new EnumMap<>(StaffRole.class);
        stored.forEach((role, byFeature) -> byFeature.forEach((feature, level) -> {
            if (isEditable(role, feature) && level != null) {
                copy.computeIfAbsent(role, r -> new EnumMap<>(Feature.class)).put(feature, level);
            }
        }));
        copy.replaceAll((role, byFeature) -> Collections.unmodifiableMap(byFeature));
        return new AccessPolicy(Collections.unmodifiableMap(copy));
    }

    /** Whether an admin may change this role's level for this item. */
    public static boolean isEditable(StaffRole role, Feature feature) {
        return role != StaffRole.ADMIN
                && !feature.alwaysOn()
                && feature.path().isPresent()
                && feature.includedFor(role);
    }

    /** The role's level for the item in this kind of school. */
    public AccessLevel levelFor(StaffRole role, SchoolCapabilities school, Feature feature) {
        if (!feature.visibleTo(role, school)) {
            return AccessLevel.NONE;
        }
        if (feature.path().isEmpty()) {
            // A group opens to show its pages: it is as open as its most open page.
            AccessLevel best = AccessLevel.NONE;
            for (Feature child : Feature.values()) {
                if (child.parent().orElse(null) == feature) {
                    AccessLevel level = levelFor(role, school, child);
                    if (level.atLeast(best)) {
                        best = level;
                    }
                }
            }
            return best;
        }
        AccessLevel mine = personal.get(feature);
        if (mine != null) {
            return mine;
        }
        if (custom != null) {
            return feature == Feature.MY_PREFERENCES ? AccessLevel.FULL : custom.levelFor(feature);
        }
        return Optional.ofNullable(limits.get(role))
                .map(byFeature -> byFeature.get(feature))
                .orElse(AccessLevel.FULL);
    }

    /** The stored choice for one cell, or empty where the role has its starting level. */
    public Optional<AccessLevel> choiceFor(StaffRole role, Feature feature) {
        return Optional.ofNullable(limits.get(role)).map(byFeature -> byFeature.get(feature));
    }

    public boolean canSee(StaffRole role, SchoolCapabilities school, Feature feature) {
        return levelFor(role, school, feature).atLeast(AccessLevel.VIEW);
    }

    /**
     * Whether a request may go ahead.
     *
     * <p>The item is the one whose guarded prefix is the longest match for the
     * path, among the items this role has at all. A path no such item covers is
     * not this policy's business -- the security rules decide it, as before --
     * so a setting can only ever take access away, never hand it out.
     */
    public boolean permits(StaffRole role, SchoolCapabilities school, String path, String httpMethod) {
        if (role == null || path == null) {
            return custom == null;
        }
        if (custom != null) {
            if (StaffEssentials.allows(path, httpMethod)) {
                return true;
            }
            if (StaffEssentials.sharedListNeeds(path, httpMethod).stream()
                    .anyMatch(f -> levelFor(role, school, f).atLeast(AccessLevel.VIEW))) {
                return true;
            }
        }
        Feature match = null;
        int longest = -1;
        for (Feature feature : Feature.values()) {
            if (!feature.includedFor(role)) {
                continue;
            }
            for (String prefix : feature.guardedPrefixes()) {
                boolean covers = path.equals(prefix) || path.startsWith(prefix + "/");
                if (covers && prefix.length() > longest) {
                    match = feature;
                    longest = prefix.length();
                }
            }
        }
        if (custom != null) {
            if (match == null) {
                // Built on a teacher account, the role is still held in by the
                // teacher rules; built on an admin account, nothing else would.
                return custom.reach() == RoleReach.OWN_CLASSES;
            }
            return levelFor(role, school, match).permits(httpMethod);
        }
        if (match == null || !match.visibleTo(role, school)) {
            // Also left alone: an item this kind of school does without. The menu
            // hides it, but whether its page opens stays as it always was.
            return true;
        }
        return levelFor(role, school, match).permits(httpMethod);
    }
}
