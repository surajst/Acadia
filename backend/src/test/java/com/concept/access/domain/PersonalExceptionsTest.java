package com.concept.access.domain;

import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class PersonalExceptionsTest {

    private static final SchoolCapabilities FULL = SchoolCapabilities.FULL;

    private static final AccessPolicy TEACHERS_WITHOUT_MESSAGES =
            AccessPolicy.of(Map.of(StaffRole.TEACHER, Map.of(Feature.MESSAGES, AccessLevel.NONE)));

    @Test
    void oneTeacherCanKeepWhatTheRoleHasOff() {
        AccessPolicy nair = TEACHERS_WITHOUT_MESSAGES.withPersonal(StaffRole.TEACHER,
                Map.of(Feature.MESSAGES, AccessLevel.FULL));
        assertThat(nair.levelFor(StaffRole.TEACHER, FULL, Feature.MESSAGES)).isEqualTo(AccessLevel.FULL);
        assertThat(nair.permits(StaffRole.TEACHER, FULL, "/web/teacher/messages", "POST")).isTrue();
        // Everyone else in the role is unchanged.
        assertThat(TEACHERS_WITHOUT_MESSAGES.permits(StaffRole.TEACHER, FULL, "/web/teacher/messages", "GET")).isFalse();
    }

    @Test
    void oneTeacherCanBeLimitedBelowTheRole() {
        AccessPolicy p = AccessPolicy.DEFAULT.withPersonal(StaffRole.TEACHER,
                Map.of(Feature.GRADEBOOK, AccessLevel.VIEW));
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/assessments", "GET")).isTrue();
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/api/teacher/assessments/create", "POST")).isFalse();
    }

    @Test
    void anExceptionNeverReachesBeyondTheAccount() {
        // A teacher account has no fee ledger; an exception cannot hand one out.
        AccessPolicy p = AccessPolicy.DEFAULT.withPersonal(StaffRole.TEACHER,
                Map.of(Feature.FEE_LEDGER, AccessLevel.FULL, Feature.ROLES_PERMISSIONS, AccessLevel.FULL));
        assertThat(p.personalChoice(Feature.FEE_LEDGER)).isEmpty();
        assertThat(p.personalChoice(Feature.ROLES_PERMISSIONS)).isEmpty();
        // Full admins have nothing to set.
        assertThat(AccessPolicy.DEFAULT.withPersonal(StaffRole.ADMIN, Map.of(Feature.TIMETABLE, AccessLevel.NONE))
                .personalChoice(Feature.TIMETABLE)).isEmpty();
    }

    @Test
    void anAccountantCanAlsoBeGivenTheTimetable() {
        CustomRole accountant = new CustomRole(UUID.randomUUID(), "Accountant", RoleReach.WHOLE_SCHOOL,
                Map.of(Feature.FEE_LEDGER, AccessLevel.FULL));
        AccessPolicy rekha = AccessPolicy.forCustomRole(accountant).withPersonal(StaffRole.ADMIN,
                Map.of(Feature.TIMETABLE, AccessLevel.VIEW, Feature.SCHOOL_MANAGEMENT, AccessLevel.FULL));
        assertThat(rekha.permits(StaffRole.ADMIN, FULL, "/web/admin/timetable", "GET")).isTrue();
        assertThat(rekha.permits(StaffRole.ADMIN, FULL, "/api/admin/timetable", "POST")).isFalse();
        // The timetable's drop-downs come with it.
        assertThat(rekha.permits(StaffRole.ADMIN, FULL, "/web/admin/staff", "GET")).isTrue();
        // Still never an admin-only page.
        assertThat(rekha.permits(StaffRole.ADMIN, FULL, "/web/admin/management", "GET")).isFalse();
    }

    @Test
    void withoutPersonalShowsWhatTheRoleGives() {
        AccessPolicy nair = TEACHERS_WITHOUT_MESSAGES.withPersonal(StaffRole.TEACHER,
                Map.of(Feature.MESSAGES, AccessLevel.FULL));
        assertThat(nair.withoutPersonal().levelFor(StaffRole.TEACHER, FULL, Feature.MESSAGES))
                .isEqualTo(AccessLevel.NONE);
    }
}
