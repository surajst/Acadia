package com.concept.family.app;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.Map;

/**
 * Where a daily quest stands on a given day, worked out from its ticks.
 *
 * A day is "done" once its tick is APPROVED, "waiting" while SUBMITTED, and
 * "missed" when there is no tick or the parent REJECTED it. Today is never
 * missed: the day isn't over.
 *
 * A SKIPPED day is a day off the child chose: it earns nothing and uses one
 * of the week's allowed misses (counting at once, even today), but it doesn't
 * break the run of days in a row.
 *
 * Without the restart rule, every approved day since the start counts. With
 * it, a calendar week (Monday to Sunday) may have up to {@code allowedMisses}
 * missed days; one more and the count starts again from the next day, and that
 * week's misses start again too.
 */
public final class DailyProgress {

    /** Day states, as the app draws them. */
    public enum State { DONE, WAITING, SKIPPED, MISSED, TODAY, FUTURE, BEFORE }

    /**
     * @param done          approved days counting towards the target (since the last restart)
     * @param run           consecutive done-or-waiting days up to today (or yesterday, if today isn't ticked yet)
     * @param restarts      how many times the count started again
     * @param countingFrom  the first day of the current count
     * @param missesThisWeek missed days this calendar week, since the count began (skips included)
     * @param skipped       days skipped since the quest started
     */
    public record Result(int done, int run, int restarts, LocalDate countingFrom, int missesThisWeek, int skipped) {}

    private DailyProgress() {}

    public static Result of(LocalDate start, LocalDate today, Map<LocalDate, String> ticks,
                            boolean restartOnMiss, int allowedMisses) {
        LocalDate from = start;
        int restarts = 0;
        int missesThisWeek = 0;
        LocalDate week = monday(start);
        // Up to yesterday, plus today if it was skipped (a skip counts the moment it's made).
        for (LocalDate d = start; d.isBefore(today) || (d.equals(today) && "SKIPPED".equals(ticks.get(d))); d = d.plusDays(1)) {
            if (!monday(d).equals(week)) {
                week = monday(d);
                missesThisWeek = 0;
            }
            if (!missed(ticks.get(d))) continue;
            missesThisWeek++;
            if (restartOnMiss && missesThisWeek > allowedMisses) {
                from = d.plusDays(1);
                restarts++;
                missesThisWeek = 0;
            }
        }
        // The misses shown are this week's, so a week that has just begun shows none.
        if (!monday(today).equals(week)) missesThisWeek = 0;

        int done = 0;
        for (Map.Entry<LocalDate, String> e : ticks.entrySet()) {
            if ("APPROVED".equals(e.getValue()) && !e.getKey().isBefore(from) && !e.getKey().isAfter(today)) done++;
        }

        // Days in a row: a skipped day is stepped over, neither adding nor breaking.
        int run = 0;
        LocalDate d = counts(ticks.get(today)) || "SKIPPED".equals(ticks.get(today)) ? today : today.minusDays(1);
        while (!d.isBefore(start)) {
            String tick = ticks.get(d);
            if ("SKIPPED".equals(tick)) { d = d.minusDays(1); continue; }
            if (!counts(tick)) break;
            run++;
            d = d.minusDays(1);
        }

        int skipped = 0;
        for (Map.Entry<LocalDate, String> e : ticks.entrySet()) {
            if ("SKIPPED".equals(e.getValue()) && !e.getKey().isBefore(start) && !e.getKey().isAfter(today)) skipped++;
        }
        return new Result(done, run, restarts, from, missesThisWeek, skipped);
    }

    /** How a single day looks on the quest's calendar. */
    public static State state(LocalDate day, LocalDate start, LocalDate today, String tick) {
        if (day.isBefore(start)) return State.BEFORE;
        if (day.isAfter(today)) return State.FUTURE;
        if ("APPROVED".equals(tick)) return State.DONE;
        if ("SUBMITTED".equals(tick)) return State.WAITING;
        if ("SKIPPED".equals(tick)) return State.SKIPPED;
        if (day.equals(today)) return State.TODAY;
        return State.MISSED;
    }

    private static boolean missed(String tick) {
        return tick == null || "REJECTED".equals(tick) || "SKIPPED".equals(tick);
    }

    private static boolean counts(String tick) {
        return "APPROVED".equals(tick) || "SUBMITTED".equals(tick);
    }

    private static LocalDate monday(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
