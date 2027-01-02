package com.concept.access.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * The left menu one person sees on one page: its sections, their items, which
 * item is the page being viewed, and where the logo takes them.
 *
 * <p>Plain data worked out by {@link #build}, so the template only draws it and
 * every rule about what shows is testable without a browser.
 */
public record Menu(List<Section> sections, String homePath) {

    public record Section(MenuGroup group, List<Item> items) {
        public String label() {
            return group.label();
        }

        public String icon() {
            return group.icon();
        }
    }

    /**
     * @param path     the page it opens; null for an item that only opens to show its children
     * @param active   this item is the page being viewed
     * @param open     a parent whose child is being viewed, so it starts opened
     * @param countKey which count pill to show, or null
     */
    public record Item(String key, String label, String path, String countKey,
                       boolean active, boolean open, List<Item> children) {
        public boolean hasChildren() {
            return !children.isEmpty();
        }
    }

    /**
     * The menu for this role and school, with the item for {@code currentPath}
     * marked.
     *
     * <p>Exactly one item is marked, the one whose page is the longest prefix of
     * the current path: {@code /web/admin/fees/collections} lights Collections,
     * not the Fee ledger at {@code /web/admin/fees} as well. A prefix rather
     * than an exact match, so a sub-page of a section still shows where you are.
     *
     * <p>A parent with no visible children is left out, and so is a section with
     * no items: an empty heading reads as a section you are missing.
     */
    public static Menu build(StaffRole role, SchoolCapabilities school, String currentPath, Feature home) {
        return build(role, school, currentPath, home, AccessPolicy.DEFAULT);
    }

    /** As above, with the school's choices about what each role may use applied. */
    public static Menu build(StaffRole role, SchoolCapabilities school, String currentPath, Feature home,
                             AccessPolicy policy) {
        Optional<Feature> active = activeFeature(role, school, currentPath, policy);

        List<Section> sections = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            List<Item> items = new ArrayList<>();
            for (Feature feature : Feature.values()) {
                if (feature.group() != group || feature.parent().isPresent() || !policy.canSee(role, school, feature)) {
                    continue;
                }
                List<Item> children = new ArrayList<>();
                for (Feature child : Feature.values()) {
                    if (child.parent().orElse(null) == feature && policy.canSee(role, school, child)) {
                        children.add(item(child, role, active, List.of()));
                    }
                }
                if (feature.path().isEmpty() && children.isEmpty()) {
                    continue;
                }
                items.add(item(feature, role, active, children));
            }
            if (!items.isEmpty()) {
                sections.add(new Section(group, List.copyOf(items)));
            }
        }
        return new Menu(List.copyOf(sections), home.path().orElse("/"));
    }

    private static Item item(Feature feature, StaffRole role, Optional<Feature> active, List<Item> children) {
        boolean isActive = active.map(a -> a == feature).orElse(false);
        boolean childActive = children.stream().anyMatch(Item::active);
        return new Item(feature.name(), feature.labelFor(role), feature.path().orElse(null),
                feature.countKey().orElse(null), isActive, childActive, List.copyOf(children));
    }

    private static Optional<Feature> activeFeature(StaffRole role, SchoolCapabilities school, String currentPath,
                                                   AccessPolicy policy) {
        if (currentPath == null || currentPath.isBlank()) {
            return Optional.empty();
        }
        Feature best = null;
        int bestLength = -1;
        for (Feature feature : Feature.values()) {
            if (!policy.canSee(role, school, feature) || feature.path().isEmpty()) {
                continue;
            }
            String path = feature.path().get();
            boolean matches = currentPath.equals(path) || currentPath.startsWith(path + "/");
            if (matches && path.length() > bestLength) {
                best = feature;
                bestLength = path.length();
            }
        }
        return Optional.ofNullable(best);
    }
}
