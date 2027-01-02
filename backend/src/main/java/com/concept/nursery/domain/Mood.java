package com.concept.nursery.domain;

/** How the child seemed today, in words a parent reads at a glance. */
public enum Mood {
    HAPPY("Happy"),
    CALM("Calm"),
    TIRED("Tired"),
    UPSET("Upset");

    private final String label;

    Mood(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
