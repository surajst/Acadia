package com.concept.nursery.domain;

/**
 * The development areas of India's National Curriculum Framework for the
 * Foundational Stage (NCF-FS 2022): its five domains of development, and the
 * positive learning habits it sets curricular goals for alongside them.
 *
 * <p>Fixed rather than configurable: a shared frame is what lets a teacher,
 * a parent and the next year's teacher read a report the same way.
 */
public enum DevelopmentArea {
    PHYSICAL("Physical development", "Physical"),
    SOCIO_EMOTIONAL("Socio-emotional and ethical development", "Socio-emotional"),
    COGNITIVE("Cognitive development", "Cognitive"),
    LANGUAGE("Language and literacy development", "Language"),
    AESTHETIC("Aesthetic and cultural development", "Aesthetic"),
    LEARNING_HABITS("Positive learning habits", "Learning habits");

    private final String label;
    private final String shortLabel;

    DevelopmentArea(String label, String shortLabel) {
        this.label = label;
        this.shortLabel = shortLabel;
    }

    /** For a column heading or a tag, where the full name does not fit. */
    public String shortLabel() {
        return shortLabel;
    }

    public String label() {
        return label;
    }

    public static java.util.Optional<DevelopmentArea> fromName(String name) {
        for (DevelopmentArea a : values()) {
            if (a.name().equals(name)) {
                return java.util.Optional.of(a);
            }
        }
        return java.util.Optional.empty();
    }
}
