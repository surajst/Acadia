package com.concept.access.domain;

import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static com.concept.access.domain.StaffRole.ADMIN;
import static com.concept.access.domain.StaffRole.PRINCIPAL;
import static com.concept.access.domain.StaffRole.TEACHER;

/**
 * Every item the staff portal's left menu can show: the one list the sidebar,
 * the home-screen choice and (next) the admin's roles screen all read.
 *
 * <p>Before this, the sidebar was HTML with a {@code th:if} per link, and which
 * role saw which link was decided there, separately from where each role lands
 * after signing in. Two lists of the same thing drift apart.
 *
 * <p>The roles on each item are who sees it <em>today</em>, matching the page
 * rules in SecurityConfig: this list changes the menu's shape, not anyone's
 * access. A principal now sees the fee ledger in the menu because they could
 * always open it (read-only, from their dashboard); nobody gains a page.
 *
 * <p>An item with children has no page of its own: it opens to show them.
 * Children are declared straight after their parent.
 */
public enum Feature {

    DASHBOARD(MenuGroup.HOME, null, "/web/admin/dashboard", "Dashboard", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, null, "/api/principal"),

    ADMISSIONS(MenuGroup.STUDENTS, null, "/web/admin/admissions", "Admissions", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null, "/api/admin/admissions"),
    DAILY_ATTENDANCE(MenuGroup.STUDENTS, null, "/web/teacher/attendance", "Daily attendance", null,
            EnumSet.of(TEACHER), SchoolCapabilities.Need.NONE, null, "/api/teacher/attendance"),
    DAILY_REPORT(MenuGroup.STUDENTS, null, "/web/teacher/daily-report", "Daily report", null,
            EnumSet.of(ADMIN, TEACHER), SchoolCapabilities.Need.EARLY_YEARS, null),
    PICKUP(MenuGroup.STUDENTS, null, "/web/teacher/pickup", "Drop-off & pick-up", null,
            EnumSet.of(ADMIN, TEACHER), SchoolCapabilities.Need.EARLY_YEARS, null),
    OBSERVATIONS(MenuGroup.STUDENTS, null, "/web/teacher/observations", "Observations & reports", null,
            EnumSet.of(ADMIN, TEACHER), SchoolCapabilities.Need.EARLY_YEARS, null),
    IMPORT_EXPORT(MenuGroup.STUDENTS, null, "/web/management/upload", "Import & export", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null, "/web/admin/export"),

    // One page, two names: for a teacher it is their verification queue; an
    // admin opening "Verification Queue" expected staff approvals and got the
    // teachers' XP and syllabus review instead.
    WORK_REVIEW(MenuGroup.ACADEMICS, null, "/web/teacher/dashboard", "Student work review", "Verification queue",
            EnumSet.of(ADMIN, PRINCIPAL, TEACHER), SchoolCapabilities.Need.NONE, "queue", "/api/teacher/queue", "/api/teacher/milestone"),
    MY_TASKS(MenuGroup.ACADEMICS, null, "/web/teacher/tasks", "My tasks", null,
            EnumSet.of(TEACHER), SchoolCapabilities.Need.NONE, null, "/api/teacher/tasks"),
    GRADEBOOK(MenuGroup.ACADEMICS, null, "/web/teacher/assessments", "Gradebook", null,
            EnumSet.of(TEACHER), SchoolCapabilities.Need.EXAM_SCORES, null, "/api/teacher/assessments"),
    TIMETABLE(MenuGroup.ACADEMICS, null, "/web/admin/timetable", "Timetable", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null, "/api/admin/timetable"),
    CURRICULUM(MenuGroup.ACADEMICS, null, "/web/admin/curriculum", "Curriculum", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.SYLLABUS, null, "/api/admin/curriculum", "/api/admin/progress"),
    SUBJECTS(MenuGroup.ACADEMICS, null, "/web/admin/subjects", "Subjects", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.SYLLABUS, null, "/api/admin/subjects"),
    TEACHER_ASSIGNMENTS(MenuGroup.ACADEMICS, null, "/web/admin/assignments", "Teacher assignments", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null, "/api/admin/assignments"),

    FEES(MenuGroup.FINANCE, null, null, "Fees & billing", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, "fees"),
    FEE_LEDGER(MenuGroup.FINANCE, FEES, "/web/admin/fees", "Fee ledger", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, null, "/api/admin/fees", "/api/principal/fees"),
    FEE_COLLECTIONS(MenuGroup.FINANCE, FEES, "/web/admin/fees/collections", "Collections", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, null),
    FEE_DEFAULTERS(MenuGroup.FINANCE, FEES, "/web/admin/fees/defaulters", "Defaulters", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, null),
    FEE_SETTINGS(MenuGroup.FINANCE, FEES, "/web/admin/fees/settings", "Fee settings", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null),

    MESSAGES(MenuGroup.COMMUNICATION, null, "/web/teacher/messages", "Messages", null,
            EnumSet.of(TEACHER), SchoolCapabilities.Need.NONE, null, "/api/messages"),
    PHOTOS(MenuGroup.COMMUNICATION, null, "/web/gallery", "Photos", null,
            EnumSet.of(ADMIN, PRINCIPAL, TEACHER), SchoolCapabilities.Need.NONE, null, "/api/gallery"),
    VIDEOS(MenuGroup.COMMUNICATION, null, "/web/teacher/videos", "Videos", null,
            EnumSet.of(TEACHER), SchoolCapabilities.Need.NONE, null, "/api/teacher/videos"),

    BUS_ROUTES(MenuGroup.TRANSPORT, null, "/web/admin/bus-routes", "Bus routes", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null),

    SCHOOL_MANAGEMENT(MenuGroup.PEOPLE, null, "/web/admin/management", "Staff & classes", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, "staff", "/web/admin/staff", "/web/admin/student", "/web/admin/parent", "/web/admin/class-sections", "/web/admin/rewards",
            "/api/principal/staff"),

    AUDIT_LOG(MenuGroup.REPORTS, null, "/web/admin/audit-log", "Audit log", null,
            EnumSet.of(ADMIN, PRINCIPAL), SchoolCapabilities.Need.NONE, null),

    ROLES_PERMISSIONS(MenuGroup.SETTINGS, null, "/web/admin/roles", "Roles & permissions", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null),
    SETUP_WIZARD(MenuGroup.SETTINGS, null, "/web/onboard/setup", "Setup wizard", null,
            EnumSet.of(ADMIN), SchoolCapabilities.Need.NONE, null),
    MY_PREFERENCES(MenuGroup.SETTINGS, null, "/web/settings/preferences", "My preferences", null,
            EnumSet.of(ADMIN, PRINCIPAL, TEACHER), SchoolCapabilities.Need.NONE, null);

    private final MenuGroup group;
    private final Feature parent;
    private final String path;
    private final String label;
    private final String teacherLabel;
    private final Set<StaffRole> roles;
    private final SchoolCapabilities.Need need;
    private final String countKey;
    private final List<String> guarded;

    Feature(MenuGroup group, Feature parent, String path, String label, String teacherLabel,
            Set<StaffRole> roles, SchoolCapabilities.Need need, String countKey, String... alsoGuards) {
        this.group = group;
        this.parent = parent;
        this.path = path;
        this.label = label;
        this.teacherLabel = teacherLabel;
        this.roles = roles;
        this.need = need;
        this.countKey = countKey;
        List<String> prefixes = new java.util.ArrayList<>();
        if (path != null) {
            prefixes.add(path);
        }
        prefixes.addAll(List.of(alsoGuards));
        this.guarded = List.copyOf(prefixes);
    }

    public MenuGroup group() {
        return group;
    }

    public Optional<Feature> parent() {
        return Optional.ofNullable(parent);
    }

    /** The page this item opens, or empty for an item that only groups its children. */
    public Optional<String> path() {
        return Optional.ofNullable(path);
    }

    public String labelFor(StaffRole role) {
        return role == TEACHER && teacherLabel != null ? teacherLabel : label;
    }

    /** Which page-supplied count pill this item shows, if any: "fees", "queue" or "staff". */
    public Optional<String> countKey() {
        return Optional.ofNullable(countKey);
    }

    /**
     * The addresses this item covers when a role's access to it is limited: its
     * page, the form actions under it, and the API its page and the app read.
     * A request under one of these is checked against the role's level for the
     * item; the longest matching prefix decides which item that is.
     */
    public List<String> guardedPrefixes() {
        return guarded;
    }

    /** Items everyone keeps, because taking them away would lock someone out or make no sense. */
    public boolean alwaysOn() {
        return this == MY_PREFERENCES || this == ROLES_PERMISSIONS;
    }

    /** Whether this role has the item at all before any admin choice: the most an admin can leave it at. */
    public boolean includedFor(StaffRole role) {
        return role != null && roles.contains(role);
    }

    /** Whether this role, in this kind of school, gets the item. */
    public boolean visibleTo(StaffRole role, SchoolCapabilities school) {
        return role != null && roles.contains(role) && school.allows(need);
    }

    /** Only an item with a page of its own can be where someone starts their day. */
    public boolean canBeHome() {
        return path != null && this != MY_PREFERENCES;
    }

    /** The item for a stored key, or empty for a key this version no longer has. */
    public static Optional<Feature> fromKey(String key) {
        if (key == null) {
            return Optional.empty();
        }
        for (Feature feature : values()) {
            if (feature.name().equals(key)) {
                return Optional.of(feature);
            }
        }
        return Optional.empty();
    }
}
