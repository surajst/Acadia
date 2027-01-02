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
        return chosen.filter(feature -> isAllowed(role, school, feature))
                .orElse(roleDefault(role));
    }

    /** The pages this person may pick from, in menu order. */
    public static List<Feature> options(StaffRole role, SchoolCapabilities school) {
        List<Feature> options = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            for (Feature feature : Feature.values()) {
                if (feature.group() == group && isAllowed(role, school, feature)) {
                    options.add(feature);
                }
            }
        }
        return List.copyOf(options);
    }

    public static boolean isAllowed(StaffRole role, SchoolCapabilities school, Feature feature) {
        return feature.canBeHome() && feature.visibleTo(role, school);
    }
}
