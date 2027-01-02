package com.concept.access.domain;

import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class HomeScreenTest {

    private static final SchoolCapabilities FULL = SchoolCapabilities.FULL;

    @Test
    void withNoChoiceEachRoleStartsWhereItAlwaysHas() {
        assertThat(HomeScreen.resolve(StaffRole.ADMIN, FULL, Optional.empty()).path()).contains("/web/admin/dashboard");
        assertThat(HomeScreen.resolve(StaffRole.PRINCIPAL, FULL, Optional.empty()).path()).contains("/web/admin/dashboard");
        assertThat(HomeScreen.resolve(StaffRole.TEACHER, FULL, Optional.empty()).path()).contains("/web/teacher/dashboard");
    }

    @Test
    void aValidChoiceWins() {
        assertThat(HomeScreen.resolve(StaffRole.ADMIN, FULL, Optional.of(Feature.FEE_COLLECTIONS)))
                .isEqualTo(Feature.FEE_COLLECTIONS);
    }

    @Test
    void aChoiceThePersonCannotOpenFallsBackToTheRoleDefault() {
        // A teacher can't open the fee ledger; signing in must not send them to a refusal.
        assertThat(HomeScreen.resolve(StaffRole.TEACHER, FULL, Optional.of(Feature.FEE_LEDGER)))
                .isEqualTo(Feature.WORK_REVIEW);
    }

    @Test
    void aChoiceTheSchoolNoLongerHasFallsBack() {
        SchoolCapabilities preschool = new SchoolCapabilities(false, false);
        assertThat(HomeScreen.resolve(StaffRole.ADMIN, preschool, Optional.of(Feature.CURRICULUM)))
                .isEqualTo(Feature.DASHBOARD);
    }

    @Test
    void groupsAndThePreferencesPageAreNeverOffered() {
        for (StaffRole role : StaffRole.values()) {
            assertThat(HomeScreen.options(role, FULL)).doesNotContain(Feature.FEES, Feature.MY_PREFERENCES);
            assertThat(HomeScreen.options(role, FULL)).contains(HomeScreen.roleDefault(role));
        }
    }
}
