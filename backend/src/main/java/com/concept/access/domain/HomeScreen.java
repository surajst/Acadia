package com.concept.access.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Where someone lands after signing in, and when they click the logo.
 *
 * <p>Their own choice when they have made one and can still open it; otherwise
 * the page their role has always landed on. A choice can stop being valid --
 * the school turns out to have no syllabus, or (next) an admin takes a page
 * away from a role -- and falling back quietly beats sending someone to a page
 * that refuses them the moment they sign in.
 */
public final class HomeScreen {

    private HomeScreen() {
    }

    /** The page each role has always started on, before anyone could choose. */
    public static Feature roleDefault(StaffRole role) {
        return switch (role) {
            case ADMIN, PRINCIPAL -> Feature.DASHBOARD;
            case TEACHER -> Feature.WORK_REVIEW;
        };
    }

    public static Feature resolve(StaffRole role, SchoolCapabilities school, Optional<Feature> chosen) {
        return resolve(role, school, chosen, AccessPolicy.DEFAULT);
    }

    /**
     * With the school's choices applied. If an admin has turned off even the
     * role's usual start page, the first page the role can still open is used;
     * My preferences is always open, so there is always one.
     */
    public static Feature resolve(StaffRole role, SchoolCapabilities school, Optional<Feature> chosen,
                                  AccessPolicy policy) {
        return chosen.filter(feature -> isAllowed(role, school, feature, policy))
                .or(() -> Optional.of(roleDefault(role)).filter(f -> policy.canSee(role, school, f)))
                .or(() -> options(role, school, policy).stream().findFirst())
                .orElse(Feature.MY_PREFERENCES);
    }

    /** The pages this person may pick from, in menu order. */
    public static List<Feature> options(StaffRole role, SchoolCapabilities school) {
        return options(role, school, AccessPolicy.DEFAULT);
    }

    public static List<Feature> options(StaffRole role, SchoolCapabilities school, AccessPolicy policy) {
        List<Feature> options = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            for (Feature feature : Feature.values()) {
                if (feature.group() == group && isAllowed(role, school, feature, policy)) {
                    options.add(feature);
                }
            }
        }
        return List.copyOf(options);
    }

    public static boolean isAllowed(StaffRole role, SchoolCapabilities school, Feature feature) {
        return isAllowed(role, school, feature, AccessPolicy.DEFAULT);
    }

    public static boolean isAllowed(StaffRole role, SchoolCapabilities school, Feature feature, AccessPolicy policy) {
        return feature.canBeHome() && policy.canSee(role, school, feature);
    }
}
