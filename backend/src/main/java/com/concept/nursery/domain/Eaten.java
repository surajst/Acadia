package com.concept.nursery.domain;

/** How much of a meal the child ate. */
public enum Eaten {
    ALL("Ate all"),
    MOST("Ate most"),
    SOME("Ate some"),
    NONE("Didn't eat");

    private final String label;

    Eaten(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
