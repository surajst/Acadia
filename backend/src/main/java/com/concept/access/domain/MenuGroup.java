package com.concept.access.domain;

/**
 * The sections of the left menu, in the order they appear.
 *
 * <p>Named after what a school does, not after how the code is split, so a new
 * office manager can find fees under Fees without knowing they live in
 * {@code /web/admin}.
 */
public enum MenuGroup {
    HOME("Home", "home"),
    STUDENTS("Students", "students"),
    ACADEMICS("Academics", "academics"),
    FINANCE("Fees", "fees"),
    COMMUNICATION("Communication", "messages"),
    TRANSPORT("Transport", "bus"),
    PEOPLE("People", "people"),
    REPORTS("Reports", "reports"),
    SETTINGS("Settings", "settings");

    private final String label;
    private final String icon;

    MenuGroup(String label, String icon) {
        this.label = label;
        this.icon = icon;
    }

    public String label() {
        return label;
    }

    /** The key of the icon the sidebar draws beside the section's name. */
    public String icon() {
        return icon;
    }
}
