package com.concept.academics.app;

import java.time.LocalDate;
import java.util.List;

/**
 * A student's marks in one subject. {@code trend} is the chronological list of percentages
 * (kept for older clients); {@code points} carries the same marks with each test's title and date,
 * so a chart can put every subject on one time axis.
 */
public record SubjectPerformance(String subjectCode, double averagePercentage, List<Double> trend, List<Point> points) {

    public SubjectPerformance(String subjectCode, double averagePercentage, List<Double> trend) {
        this(subjectCode, averagePercentage, trend, List.of());
    }

    public record Point(String title, LocalDate date, double percentage) {}
}
