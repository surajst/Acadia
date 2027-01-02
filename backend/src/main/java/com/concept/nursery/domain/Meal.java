package com.concept.nursery.domain;

/** The meals a nursery day has. */
public enum Meal {
    MORNING_SNACK("Morning snack"),
    LUNCH("Lunch"),
    AFTERNOON_SNACK("Afternoon snack");

    private final String label;

    Meal(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
