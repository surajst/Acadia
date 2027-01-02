package com.concept.tenant;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class AcademicYearStartTest {

    @Test
    void aSchoolCreatedBetweenJanuaryAndMayIsInTheYearThatBeganLastJune() {
        assertThat(TenantOnboardingService.academicYearStarting(LocalDate.of(2027, 1, 2))).isEqualTo(2026);
        assertThat(TenantOnboardingService.academicYearStarting(LocalDate.of(2027, 5, 31))).isEqualTo(2026);
    }

    @Test
    void fromJuneTheNewYearHasBegun() {
        assertThat(TenantOnboardingService.academicYearStarting(LocalDate.of(2027, 6, 1))).isEqualTo(2027);
        assertThat(TenantOnboardingService.academicYearStarting(LocalDate.of(2026, 12, 28))).isEqualTo(2026);
    }
}
