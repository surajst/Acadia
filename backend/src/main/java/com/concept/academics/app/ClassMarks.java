package com.concept.academics.app;

import java.util.Map;

/**
 * One grade's average marks per term, for the principal's "marks by class" chart.
 * {@code averages} holds only terms with marks; keys are TERM1, TERM2, FINAL.
 */
public record ClassMarks(String gradeName, Map<String, Integer> averages, long students) {

    /** Sort key: the first number in the name ("Grade 10" → 10), names without one last. */
    static int order(String gradeName) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\d+").matcher(gradeName == null ? "" : gradeName);
        return m.find() ? Integer.parseInt(m.group()) : Integer.MAX_VALUE;
    }
}
