package com.concept.nursery.domain;

import java.time.LocalDate;

/**
 * Which days a teacher can write or change a report for: today, and the week
 * before it -- enough to finish yesterday's after a busy day, not so much that
 * last month's reports change under a parent who already read them.
 */
public final class ReportDates {

    public static final int DAYS_BACK = 7;

    private ReportDates() {
    }

    public static void check(LocalDate date, LocalDate today) {
        if (date == null) {
            throw new IllegalArgumentException("Choose a day.");
        }
        if (date.isAfter(today)) {
            throw new IllegalArgumentException("A report can't be written for a day that hasn't happened yet.");
        }
        if (date.isBefore(today.minusDays(DAYS_BACK))) {
            throw new IllegalArgumentException("Reports can only be written or changed for the last "
                    + DAYS_BACK + " days.");
        }
    }
}
