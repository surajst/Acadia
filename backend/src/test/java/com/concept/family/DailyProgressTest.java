package com.concept.family;

import com.concept.family.app.DailyProgress;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The counting rules for daily quests, on fixed dates. */
class DailyProgressTest {

    // A Monday, so weeks line up with the dates below.
    private static final LocalDate MON = LocalDate.of(2026, 11, 2);

    private static Map<LocalDate, String> approved(int... offsets) {
        Map<LocalDate, String> m = new HashMap<>();
        for (int o : offsets) m.put(MON.plusDays(o), "APPROVED");
        return m;
    }

    @Test
    void withoutTheRestartRuleEveryApprovedDayCounts() {
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(9), approved(0, 1, 4, 5, 8), false, 0);
        assertEquals(5, r.done());
        assertEquals(0, r.restarts());
    }

    @Test
    void aStrictQuestRestartsAfterAnyMiss() {
        // Done Mon, Tue; missed Wed; done Thu, Fri. Today is Sat.
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(5), approved(0, 1, 3, 4), true, 0);
        assertEquals(2, r.done());
        assertEquals(1, r.restarts());
        assertEquals(MON.plusDays(3), r.countingFrom());
        assertEquals(2, r.run());
    }

    @Test
    void allowedMissesInAWeekAreForgiven() {
        // Two misses (Wed, Thu) with two allowed: nothing restarts.
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(6), approved(0, 1, 4, 5), true, 2);
        assertEquals(4, r.done());
        assertEquals(0, r.restarts());
        assertEquals(2, r.missesThisWeek());
        // A third miss that week restarts the count from the next day.
        r = DailyProgress.of(MON, MON.plusDays(6), approved(0, 1, 5), true, 2);
        assertEquals(1, r.done());
        assertEquals(1, r.restarts());
    }

    @Test
    void misseAllowanceStartsAgainEachWeek() {
        // One miss on Sunday, one on the next Monday, one allowed per week: no restart.
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(9), approved(0, 1, 2, 3, 4, 5, 8), true, 1);
        assertEquals(7, r.done());
        assertEquals(0, r.restarts());
    }

    @Test
    void aRejectedDayIsAMissAndAWaitingDayIsNot() {
        Map<LocalDate, String> t = approved(0, 2);
        t.put(MON.plusDays(1), "SUBMITTED");
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(3), t, true, 0);
        assertEquals(2, r.done());
        assertEquals(0, r.restarts());
        assertEquals(3, r.run());
        t.put(MON.plusDays(1), "REJECTED");
        r = DailyProgress.of(MON, MON.plusDays(3), t, true, 0);
        assertEquals(1, r.done());
        assertEquals(1, r.restarts());
    }

    @Test
    void todayIsNeverAMiss() {
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(2), approved(0, 1), true, 0);
        assertEquals(2, r.done());
        assertEquals(0, r.restarts());
        assertEquals(2, r.run());
        assertEquals(DailyProgress.State.TODAY, DailyProgress.state(MON.plusDays(2), MON, MON.plusDays(2), null));
    }

    @Test
    void aSkippedDayKeepsTheRunButUsesAMiss() {
        // Done Mon, Tue; skipped Wed; done Thu; today is Fri.
        Map<LocalDate, String> t = approved(0, 1, 3);
        t.put(MON.plusDays(2), "SKIPPED");
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(4), t, true, 1);
        assertEquals(3, r.done());
        assertEquals(3, r.run(), "the skip is stepped over, not a break");
        assertEquals(1, r.missesThisWeek());
        assertEquals(1, r.skipped());
        assertEquals(0, r.restarts());
        assertEquals(DailyProgress.State.SKIPPED, DailyProgress.state(MON.plusDays(2), MON, MON.plusDays(4), "SKIPPED"));
    }

    @Test
    void skippingTodayCountsAtOnce() {
        Map<LocalDate, String> t = approved(0, 1);
        t.put(MON.plusDays(2), "SKIPPED");
        DailyProgress.Result r = DailyProgress.of(MON, MON.plusDays(2), t, true, 2);
        assertEquals(1, r.missesThisWeek(), "today's skip uses a miss straight away");
        assertEquals(2, r.run());
        assertEquals(1, r.skipped());
    }
}
