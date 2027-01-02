package com.concept.nursery.domain;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DailyEntryTest {

    private static DailyEntry nap(String from, String to) {
        return new DailyEntry(null, Map.of(), false, from == null ? null : LocalTime.parse(from),
                to == null ? null : LocalTime.parse(to), null, Set.of(), null);
    }

    @Test
    void anEmptyDayIsEmpty() {
        assertThat(DailyEntry.empty().isEmpty()).isTrue();
        assertThat(new DailyEntry(null, Map.of(), false, null, null, null, Set.of(), "   ").isEmpty()).isTrue();
        assertThat(new DailyEntry(Mood.CALM, Map.of(), false, null, null, null, Set.of(), null).isEmpty()).isFalse();
        assertThat(new DailyEntry(null, Map.of(), true, null, null, null, Set.of(), null).isEmpty()).isFalse();
    }

    @Test
    void aNapMustMakeSense() {
        assertThat(nap("13:00", "14:15").napLength()).isEqualTo("1 h 15 min");
        assertThat(nap("13:00", "13:40").napLength()).isEqualTo("40 min");
        assertThat(nap("13:00", "15:00").napLength()).isEqualTo("2 h");
        assertThatThrownBy(() -> nap("14:00", "13:00")).hasMessageContaining("end after it starts");
        assertThatThrownBy(() -> nap("13:00", null)).hasMessageContaining("both a start and an end");
        assertThatThrownBy(() -> nap("09:00", "15:00")).hasMessageContaining("five hours");
        assertThatThrownBy(() -> new DailyEntry(null, Map.of(), true, LocalTime.NOON, LocalTime.of(13, 0), null,
                Set.of(), null)).hasMessageContaining("no nap");
    }

    @Test
    void toiletVisitsAndNotesHaveSensibleLimits() {
        assertThatThrownBy(() -> new DailyEntry(null, Map.of(), false, null, null, 40, Set.of(), null))
                .hasMessageContaining("between 0 and 15");
        assertThatThrownBy(() -> new DailyEntry(null, Map.of(), false, null, null, null, Set.of(), "x".repeat(501)))
                .hasMessageContaining("500");
    }

    @Test
    void reportsCanBeWrittenForTodayAndTheWeekBefore() {
        LocalDate today = LocalDate.of(2027, 1, 15);
        ReportDates.check(today, today);
        ReportDates.check(today.minusDays(7), today);
        assertThatThrownBy(() -> ReportDates.check(today.plusDays(1), today)).hasMessageContaining("hasn't happened");
        assertThatThrownBy(() -> ReportDates.check(today.minusDays(8), today)).hasMessageContaining("last 7 days");
    }

    @Test
    void earlyYearsIsEveryPreschoolClassAndAKTenSchoolsPrePrimary() {
        assertThat(EarlyYears.covers("PRESCHOOL", "Anything")).isTrue();
        assertThat(EarlyYears.covers("K10", "Nursery")).isTrue();
        assertThat(EarlyYears.covers("K10", " UKG ")).isTrue();
        assertThat(EarlyYears.covers("K10", "Class 1")).isFalse();
        assertThat(EarlyYears.covers("SECONDARY", "Nursery")).isFalse();
        assertThat(EarlyYears.covers("PRIMARY", "LKG")).isFalse();
    }
}
