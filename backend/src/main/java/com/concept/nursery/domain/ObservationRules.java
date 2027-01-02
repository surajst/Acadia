package com.concept.nursery.domain;

import java.time.LocalDate;

/**
 * What makes an observation and a term report valid.
 *
 * <p>An observation records something that happened, so it cannot be dated in
 * the future, and it has to say what the child did -- a photo alone tells the
 * next teacher nothing. A photo needs the parents' photo consent on file.
 */
public final class ObservationRules {

    public static final int MAX_NOTE = 600;
    public static final int MAX_TITLE = 60;
    public static final int MAX_AREA_COMMENT = 800;
    public static final int MAX_OVERALL = 1500;

    private ObservationRules() {
    }

    public static String checkObservation(String note, LocalDate observedOn, LocalDate today) {
        String cleaned = note == null ? "" : note.trim();
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Write what the child did.");
        }
        if (cleaned.length() > MAX_NOTE) {
            throw new IllegalArgumentException("Keep the note under " + MAX_NOTE + " characters.");
        }
        if (observedOn == null || observedOn.isAfter(today)) {
            throw new IllegalArgumentException("An observation can't be dated in the future.");
        }
        return cleaned;
    }

    public static void checkPhotoConsent(boolean consent, String childName) {
        if (!consent) {
            throw new IllegalArgumentException("There's no photo consent on file for " + childName
                    + ". Save the note without the photo.");
        }
    }

    public static String checkTerm(String title, LocalDate from, LocalDate to) {
        String cleaned = title == null ? "" : title.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException("Name the report, for example Term 1.");
        }
        if (cleaned.length() > MAX_TITLE) {
            throw new IllegalArgumentException("Keep the report's name short.");
        }
        if (from == null || to == null || to.isBefore(from)) {
            throw new IllegalArgumentException("The term has to end after it starts.");
        }
        return cleaned;
    }

    /** Publishing needs something in every area, so a parent never reads a report with gaps. */
    public static void checkPublishable(java.util.Map<DevelopmentArea, Progress> levels) {
        java.util.List<String> missing = new java.util.ArrayList<>();
        for (DevelopmentArea area : DevelopmentArea.values()) {
            if (levels.get(area) == null) {
                missing.add(area.label());
            }
        }
        if (!missing.isEmpty()) {
            throw new IllegalArgumentException("Choose where the child is in every area before publishing: "
                    + String.join(", ", missing) + ".");
        }
    }
}
