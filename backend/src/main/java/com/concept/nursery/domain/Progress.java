package com.concept.nursery.domain;

/**
 * Where a child is in one area this term, in words for a parent rather than a
 * grade: a three-year-old is not passing or failing anything.
 */
public enum Progress {
    BEGINNING("Beginning to show this"),
    DEVELOPING("Developing well"),
    CONFIDENT("Confident");

    private final String label;

    Progress(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    public static java.util.Optional<Progress> fromName(String name) {
        for (Progress p : values()) {
            if (p.name().equals(name)) {
                return java.util.Optional.of(p);
            }
        }
        return java.util.Optional.empty();
    }
}
