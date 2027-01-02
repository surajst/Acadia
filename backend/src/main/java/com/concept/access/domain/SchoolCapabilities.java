package com.concept.access.domain;

/**
 * What kind of school this is, as far as the menu cares.
 *
 * <p>A pre-school has no syllabus and no exam scores, so Curriculum, Subjects
 * and Gradebook would open pages with nothing to do on them. The sidebar used
 * to ask {@code school.hasSyllabus} in the template; the same question now
 * lives with the rest of the menu rules. Nursery pages need the opposite: a
 * school with early-years classes (a preschool, or a K-10 school's Nursery to
 * UKG).
 */
public record SchoolCapabilities(boolean syllabus, boolean examScores, boolean earlyYears) {

    /**
     * What a school with a full syllabus and exam scores can do: the safe
     * default when the type is unknown. No early-years classes: nursery pages
     * appear only for a school known to have them.
     */
    public static final SchoolCapabilities FULL = new SchoolCapabilities(true, true, false);

    /** A school with no early-years classes. */
    public SchoolCapabilities(boolean syllabus, boolean examScores) {
        this(syllabus, examScores, false);
    }

    public enum Need { NONE, SYLLABUS, EXAM_SCORES, EARLY_YEARS }

    public boolean allows(Need need) {
        return switch (need) {
            case NONE -> true;
            case SYLLABUS -> syllabus;
            case EXAM_SCORES -> examScores;
            case EARLY_YEARS -> earlyYears;
        };
    }
}
