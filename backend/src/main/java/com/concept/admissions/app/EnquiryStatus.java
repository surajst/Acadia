package com.concept.admissions.app;

/**
 * Where an enquiry stands. The order is the usual path a family takes; a team
 * may skip steps (a walk-in can apply the same day), so any open status may move
 * to any other. Two rules hold:
 * <ul>
 *   <li>ADMITTED is final -- by then there is a pupil, and undoing that is a
 *       roster change, not an admissions one.</li>
 *   <li>NOT_JOINING is not final -- families change their minds, so it can be
 *       reopened to any open status.</li>
 * </ul>
 */
public enum EnquiryStatus {
    NEW("New"),
    CONTACTED("Contacted"),
    VISIT_BOOKED("Visit booked"),
    APPLIED("Applied"),
    ADMITTED("Admitted"),
    NOT_JOINING("Not joining");

    private final String label;

    EnquiryStatus(String label) { this.label = label; }

    public String label() { return label; }

    /** Still something for the team to act on. */
    public boolean isOpen() { return this != ADMITTED && this != NOT_JOINING; }

    public boolean canMoveTo(EnquiryStatus target) {
        return target != null && target != this && this != ADMITTED;
    }

    /** Parses a stored or submitted name; null when it is not one of ours. */
    public static EnquiryStatus parse(String name) {
        if (name == null) return null;
        try {
            return valueOf(name.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
