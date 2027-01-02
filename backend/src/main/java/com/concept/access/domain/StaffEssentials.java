package com.concept.access.domain;

import java.util.List;

/**
 * What every signed-in staff member keeps, whatever their role: signing in and
 * out, their own home screen and preferences, their notifications, the
 * portal's styles and scripts, and the school's subject and class names.
 *
 * <p>Two lists belong to Staff &amp; classes but are read by other pages too:
 * the classes and the staff directory, which the timetable fills its drop-downs
 * from. The staff directory carries email addresses, so it is not for everyone:
 * {@link #sharedListNeeds} says which page a role must have to read them.
 *
 * <p>It matters for roles that reach the whole school. Those are built on admin
 * accounts, which the security rules let in almost everywhere, so they start
 * closed instead: a request is allowed only if a page the role was given
 * covers it, or it is on this list.
 */
public final class StaffEssentials {

    private static final List<String> ANY_METHOD = List.of(
            "/", "/login", "/logout", "/error", "/web/home", "/web/settings",
            "/api/notifications", "/api/mobile/user", "/api/mobile/auth",
            "/css", "/js", "/images", "/favicon.ico", "/favicon.png", "/webjars",
            "/actuator/health", "/actuator/info");

    private static final List<String> READ_ONLY = List.of(
            "/feed", "/api/subjects", "/api/teacher/grade-options", "/api/teacher/section-options");

    private static final java.util.Map<String, java.util.Set<Feature>> SHARED_LISTS = java.util.Map.of(
            "/web/admin/class-sections", java.util.Set.of(Feature.TIMETABLE),
            "/web/admin/staff", java.util.Set.of(Feature.TIMETABLE));

    private StaffEssentials() {
    }

    public static boolean allows(String path, String httpMethod) {
        if (path == null) {
            return false;
        }
        if (ANY_METHOD.stream().anyMatch(p -> covers(p, path))) {
            return true;
        }
        return AccessLevel.VIEW.permits(httpMethod) && READ_ONLY.stream().anyMatch(p -> covers(p, path));
    }

    /**
     * For a shared list read from another page: the pages any one of which lets
     * a role read it. Empty for every other request, including any change.
     */
    public static java.util.Set<Feature> sharedListNeeds(String path, String httpMethod) {
        if (path == null || !AccessLevel.VIEW.permits(httpMethod)) {
            return java.util.Set.of();
        }
        return SHARED_LISTS.getOrDefault(path, java.util.Set.of());
    }

    private static boolean covers(String prefix, String path) {
        if (prefix.equals("/")) {
            return path.equals("/");
        }
        return path.equals(prefix) || path.startsWith(prefix + "/");
    }
}
