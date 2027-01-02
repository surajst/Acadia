package com.concept.nursery.domain;

/** Something the teacher asks the parents to send in tomorrow. */
public enum SendRequest {
    SPARE_CLOTHES("Spare clothes"),
    DIAPERS("Diapers"),
    WIPES("Wipes"),
    WATER_BOTTLE("Water bottle"),
    TIFFIN("Tiffin");

    private final String label;

    SendRequest(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
