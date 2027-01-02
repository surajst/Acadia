package com.concept.access.domain;

/**
 * What kind of school this is, as far as the menu cares.
 *
 * <p>A pre-school has no syllabus and no exam scores, so Curriculum, Subjects
 * and Gradebook would open pages with nothing to do on them. The sidebar used
 * to ask {@code school.hasSyllabus} in the template; the same question now
 * lives with the rest of the menu rules.
 */
public record SchoolCapabilities(boolean syllabus, boolean examScores) {

    /** What a school with a full syllabus and exam scores can do: the safe default when the type is unknown. */
    public static final SchoolCapabilities FULL = new SchoolCapabilities(true, true);

    public enum Need { NONE, SYLLABUS, EXAM_SCORES }

    public boolean allows(Need need) {
        return switch (need) {
            case NONE -> true;
            case SYLLABUS -> syllabus;
            case EXAM_SCORES -> examScores;
        };
    }
}
