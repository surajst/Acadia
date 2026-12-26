package com.concept.dashboard.web;

import com.concept.academics.app.ClassMarks;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Turns the school's marks by class into the geometry of a grouped bar chart, so the
 * template only draws: one group per grade, one bar per term with marks, 0 to 100 percent.
 */
public record MarksByClassChart(int width, int height, int baseline, List<Grid> grid, List<Group> groups,
                                List<Legend> legend, String summary) {

    public record Grid(int y, String label) {}
    public record Bar(int x, int y, int w, int h, String color, int value, String term) {}
    public record Group(String label, int labelX, long students, List<Bar> bars) {}
    public record Legend(String term, String color) {}

    static final Map<String, String> TERMS = new LinkedHashMap<>();
    static {
        TERMS.put("TERM1", "Term 1");
        TERMS.put("TERM2", "Term 2");
        TERMS.put("FINAL", "Final");
    }
    /** Lightest to strongest; the latest term with marks always gets the strongest. */
    static final List<String> PALETTE = List.of("#C9C8F4", "#8E8DEB", "#5B5BD6");

    private static final int LEFT = 40, TOP = 22, BOTTOM = 34, BAR = 18, GAP = 3;

    /** Null when there is nothing to draw. */
    public static MarksByClassChart of(List<ClassMarks> marks) {
        if (marks == null || marks.isEmpty()) return null;
        List<String> terms = TERMS.keySet().stream()
                .filter(t -> marks.stream().anyMatch(m -> m.averages().containsKey(t))).toList();
        int groupWidth = Math.max(terms.size() * (BAR + GAP) + 26, 104);
        Map<String, String> colors = new LinkedHashMap<>();
        for (int j = 0; j < terms.size(); j++) colors.put(terms.get(j), PALETTE.get(PALETTE.size() - terms.size() + j));
        int width = Math.max(LEFT + marks.size() * groupWidth + 8, 360);
        int height = 240, baseline = height - BOTTOM;
        double scale = (baseline - TOP) / 100.0;

        List<Grid> grid = new ArrayList<>();
        for (int g = 0; g <= 100; g += 25) grid.add(new Grid((int) Math.round(baseline - g * scale), g + "%"));

        List<Group> groups = new ArrayList<>();
        List<String> said = new ArrayList<>();
        for (int i = 0; i < marks.size(); i++) {
            ClassMarks m = marks.get(i);
            int start = LEFT + i * groupWidth + (groupWidth - terms.size() * (BAR + GAP) + GAP) / 2;
            List<Bar> bars = new ArrayList<>();
            List<String> parts = new ArrayList<>();
            for (int j = 0; j < terms.size(); j++) {
                Integer v = m.averages().get(terms.get(j));
                if (v == null) continue;
                int value = Math.max(0, Math.min(100, v));
                int h = (int) Math.round(value * scale);
                bars.add(new Bar(start + j * (BAR + GAP), baseline - h, BAR, h, colors.get(terms.get(j)), value, TERMS.get(terms.get(j))));
                parts.add(TERMS.get(terms.get(j)) + " " + value + "%");
            }
            groups.add(new Group(m.gradeName(), LEFT + i * groupWidth + groupWidth / 2, m.students(), bars));
            said.add(m.gradeName() + ": " + String.join(", ", parts));
        }
        List<Legend> legend = terms.stream().map(t -> new Legend(TERMS.get(t), colors.get(t))).toList();
        return new MarksByClassChart(width, height, baseline, grid, groups, legend,
                "Average marks by class. " + String.join("; ", said) + ".");
    }
}
