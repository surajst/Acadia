package com.concept.access.domain;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CustomRoleTest {

    private static final SchoolCapabilities FULL = SchoolCapabilities.FULL;

    private static CustomRole office(Map<Feature, AccessLevel> grants) {
        return new CustomRole(UUID.randomUUID(), "Accountant", RoleReach.WHOLE_SCHOOL, grants);
    }

    private static CustomRole teaching(Map<Feature, AccessLevel> grants) {
        return new CustomRole(UUID.randomUUID(), "Sports coach", RoleReach.OWN_CLASSES, grants);
    }

    private static boolean officeMay(AccessPolicy p, String path, String method) {
        return p.permits(StaffRole.ADMIN, FULL, path, method);
    }

    @Test
    void aNewRoleHasNothing() {
        CustomRole role = office(Map.of());
        for (Feature f : Feature.values()) {
            if (f != Feature.MY_PREFERENCES && f.path().isPresent()) {
                assertThat(AccessPolicy.forCustomRole(role).levelFor(StaffRole.ADMIN, FULL, f)).as(f.name())
                        .isEqualTo(AccessLevel.NONE);
            }
        }
        assertThat(AccessPolicy.forCustomRole(role).levelFor(StaffRole.ADMIN, FULL, Feature.MY_PREFERENCES))
                .isEqualTo(AccessLevel.FULL);
    }

    @Test
    void anAdminsPowerOverAccountsCannotBeGiven() {
        CustomRole role = office(Map.of(
                Feature.SCHOOL_MANAGEMENT, AccessLevel.FULL,
                Feature.IMPORT_EXPORT, AccessLevel.FULL,
                Feature.SETUP_WIZARD, AccessLevel.FULL,
                Feature.ROLES_PERMISSIONS, AccessLevel.FULL,
                Feature.FEE_LEDGER, AccessLevel.FULL));
        assertThat(role.grants()).containsOnlyKeys(Feature.FEE_LEDGER);
        assertThat(CustomRole.grantable(RoleReach.WHOLE_SCHOOL)).doesNotContainAnyElementsOf(CustomRole.ADMIN_ONLY);
    }

    @Test
    void aRoleOnlyHoldsPagesItsKindOfAccountHas() {
        // Messages is a teacher page; an office role cannot be given it.
        assertThat(office(Map.of(Feature.MESSAGES, AccessLevel.FULL)).grants()).isEmpty();
        // The timetable editor is an admin page; a teaching role cannot be given it.
        assertThat(teaching(Map.of(Feature.TIMETABLE, AccessLevel.FULL)).grants()).isEmpty();
    }

    @Test
    void anOfficeRoleOpensOnlyWhatItWasGiven() {
        AccessPolicy p = AccessPolicy.forCustomRole(office(Map.of(Feature.FEE_LEDGER, AccessLevel.FULL)));
        assertThat(officeMay(p, "/web/admin/fees", "GET")).isTrue();
        assertThat(officeMay(p, "/web/admin/fees/collect", "POST")).isTrue();
        assertThat(officeMay(p, "/api/admin/fees/123/waiver/request", "POST")).isTrue();

        // Other pages, and the APIs behind them, are shut.
        assertThat(officeMay(p, "/web/admin/fees/collections", "GET")).isFalse();
        assertThat(officeMay(p, "/web/admin/timetable", "GET")).isFalse();
        assertThat(officeMay(p, "/api/admin/timetable", "GET")).isFalse();
        assertThat(officeMay(p, "/web/admin/staff/add", "POST")).isFalse();
        assertThat(officeMay(p, "/web/admin/roles", "GET")).isFalse();
        // Addresses no page covers, which an admin account could otherwise reach.
        assertThat(officeMay(p, "/web/admin/demo/reset", "POST")).isFalse();
        assertThat(officeMay(p, "/actuator/metrics", "GET")).isFalse();
        assertThat(officeMay(p, "/web/teacher/student/1", "GET")).isFalse();
        assertThat(officeMay(p, "/api/admin/tenup", "GET")).isFalse();
    }

    @Test
    void everyoneKeepsTheEssentials() {
        AccessPolicy p = AccessPolicy.forCustomRole(office(Map.of()));
        for (String path : List.of("/web/home", "/web/settings/preferences", "/logout", "/css/design-system.css",
                "/js/ui-loaders.js", "/api/notifications", "/api/mobile/user/access", "/actuator/health")) {
            assertThat(officeMay(p, path, "GET")).as(path).isTrue();
        }
        assertThat(officeMay(p, "/api/subjects", "GET")).isTrue();
        assertThat(officeMay(p, "/api/subjects", "POST")).isFalse();
    }

    @Test
    void viewOnlyReadsButDoesNotSave() {
        AccessPolicy p = AccessPolicy.forCustomRole(office(Map.of(Feature.FEE_LEDGER, AccessLevel.VIEW)));
        assertThat(officeMay(p, "/web/admin/fees", "GET")).isTrue();
        assertThat(officeMay(p, "/web/admin/fees/collect", "POST")).isFalse();
    }

    @Test
    void theStaffDirectoryIsOnlyForRolesWhosePagesReadIt() {
        AccessPolicy fees = AccessPolicy.forCustomRole(office(Map.of(Feature.FEE_LEDGER, AccessLevel.FULL)));
        assertThat(officeMay(fees, "/web/admin/staff", "GET")).isFalse();

        AccessPolicy timetable = AccessPolicy.forCustomRole(office(Map.of(Feature.TIMETABLE, AccessLevel.VIEW)));
        assertThat(officeMay(timetable, "/web/admin/staff", "GET")).isTrue();
        assertThat(officeMay(timetable, "/web/admin/class-sections", "GET")).isTrue();
        assertThat(officeMay(timetable, "/web/admin/staff/add", "POST")).isFalse();
        assertThat(officeMay(timetable, "/web/admin/class-sections/add", "POST")).isFalse();
    }

    @Test
    void aTeachingRoleIsStillHeldInByTheTeacherRules() {
        AccessPolicy p = AccessPolicy.forCustomRole(teaching(Map.of(Feature.MY_TASKS, AccessLevel.FULL)));
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/tasks", "POST")).isTrue();
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/messages", "GET")).isFalse();
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/api/messages/conversations", "GET")).isFalse();
        // Not covered by any page: left to the security rules, as for every teacher.
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/timetable", "GET")).isTrue();
    }

    @Test
    void theMenuShowsOnlyTheRolesPages() {
        AccessPolicy p = AccessPolicy.forCustomRole(office(Map.of(
                Feature.FEE_LEDGER, AccessLevel.FULL, Feature.FEE_DEFAULTERS, AccessLevel.VIEW)));
        Feature home = HomeScreen.resolve(StaffRole.ADMIN, FULL, java.util.Optional.empty(), p);
        Menu menu = Menu.build(StaffRole.ADMIN, FULL, "/web/admin/fees", home, p);
        List<String> keys = menu.sections().stream().flatMap(s -> s.items().stream())
                .flatMap(i -> java.util.stream.Stream.concat(java.util.stream.Stream.of(i), i.children().stream()))
                .map(Menu.Item::key).toList();
        assertThat(keys).contains("FEES", "FEE_LEDGER", "FEE_DEFAULTERS", "MY_PREFERENCES")
                .doesNotContain("DASHBOARD", "ROLES_PERMISSIONS", "SCHOOL_MANAGEMENT", "FEE_COLLECTIONS");
        // They land on a page they have, not the dashboard they don't.
        assertThat(home).isIn(Feature.FEE_LEDGER, Feature.FEE_DEFAULTERS);
    }

    @Test
    void aRoleNeedsAShortRealName() {
        assertThat(CustomRole.cleanName("  Front   office ")).isEqualTo("Front office");
        assertThatThrownBy(() -> CustomRole.cleanName("   ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> CustomRole.cleanName("x".repeat(61))).isInstanceOf(IllegalArgumentException.class);
    }
}
