package com.concept.admissions.app;

/** How the enquiry reached the school. */
public enum EnquirySource {
    PHONE_AGENT("Calling agent"),
    PHONE_OFFICE("Phone (office)"),
    WALK_IN("Walk-in"),
    WEBSITE("Website");

    private final String label;

    EnquirySource(String label) { this.label = label; }

    public String label() { return label; }

    public static EnquirySource parse(String name) {
        if (name == null) return null;
        try {
            return valueOf(name.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
