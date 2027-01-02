package com.concept.nursery.domain;

import java.util.Locale;
import java.util.Set;

/**
 * Which classes are early years: every level of a preschool, and the
 * pre-primary levels of a school that runs from kindergarten up.
 *
 * <p>Nursery features -- the daily report, secure pick-up, observations --
 * belong to these classes only. A Class 7 teacher in a K-10 school has no use
 * for a nap log, and its parents should not be offered one.
 */
public final class EarlyYears {

    private static final Set<String> PRE_PRIMARY = Set.of(
            "pre-nursery", "prenursery", "playgroup", "play group", "nursery", "lkg", "ukg",
            "kg", "kg1", "kg2", "kg 1", "kg 2", "junior kg", "senior kg");

    private EarlyYears() {
    }

    /**
     * @param schoolType the school type's name (PRESCHOOL, PRIMARY, SECONDARY, K10)
     * @param gradeName  the class's level, as the school named it
     */
    public static boolean covers(String schoolType, String gradeName) {
        if ("PRESCHOOL".equals(schoolType)) {
            return true;
        }
        if (!"K10".equals(schoolType) || gradeName == null) {
            return false;
        }
        return PRE_PRIMARY.contains(gradeName.trim().toLowerCase(Locale.ROOT));
    }

    /** Whether a school of this type has any early-years classes at all. */
    public static boolean schoolHasEarlyYears(String schoolType) {
        return "PRESCHOOL".equals(schoolType) || "K10".equals(schoolType);
    }
}
