package com.concept.academics.app;

import com.concept.academics.data.AssessmentTerm;
import com.concept.academics.data.GradeTermAverage;
import com.concept.academics.data.StudentAssessmentScore;
import com.concept.academics.data.StudentAssessmentScoreRepository;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class AssessmentService {

    @Autowired
    private StudentAssessmentScoreRepository scoreRepository;

    /**
     * Aggregates a student's scores per subject: average percentage across all
     * graded assessments, plus the trend (chronological list of percentages)
     * so the client can render a sparkline.
     */
    public List<SubjectPerformance> getSubjectPerformance(UUID studentId) {
        List<StudentAssessmentScore> scores = scoreRepository.findByStudentId(studentId);

        Map<String, List<StudentAssessmentScore>> bySubject = scores.stream()
                .collect(Collectors.groupingBy(s -> s.getAssessment().getSubjectCode()));

        return bySubject.entrySet().stream()
                .map(entry -> {
                    List<StudentAssessmentScore> subjectScores = entry.getValue().stream()
                            .sorted(Comparator.comparing(s -> s.getAssessment().getAssessmentDate()))
                            .collect(Collectors.toList());

                    List<Double> percentages = subjectScores.stream()
                            .map(s -> 100.0 * s.getScore() / s.getAssessment().getMaxScore())
                            .collect(Collectors.toList());

                    double average = percentages.stream()
                            .mapToDouble(Double::doubleValue)
                            .average()
                            .orElse(0.0);

                    List<SubjectPerformance.Point> points = subjectScores.stream()
                            .map(s -> new SubjectPerformance.Point(s.getAssessment().getTitle(),
                                    s.getAssessment().getAssessmentDate(),
                                    Math.round(1000.0 * s.getScore() / s.getAssessment().getMaxScore()) / 10.0))
                            .collect(Collectors.toList());

                    return new SubjectPerformance(entry.getKey(), Math.round(average * 10) / 10.0, percentages, points);
                })
                .sorted(Comparator.comparing(SubjectPerformance::subjectCode))
                .collect(Collectors.toList());
    }

    /**
     * The school's average marks per grade and term, grades in class order. Empty when no marks
     * have been entered. Percentages are rounded to whole numbers for display.
     */
    public List<ClassMarks> marksByClass(UUID tenantId) {
        if (tenantId == null) return List.of();
        Map<String, Map<String, Integer>> byGrade = new java.util.LinkedHashMap<>();
        Map<String, Long> students = new java.util.HashMap<>();
        for (GradeTermAverage row : scoreRepository.averageByGradeAndTerm(tenantId)) {
            if (row.getGradeName() == null || row.getAverage() == null || row.getTerm() == null) continue;
            byGrade.computeIfAbsent(row.getGradeName(), g -> new java.util.LinkedHashMap<>())
                    .put(row.getTerm().name(), (int) Math.round(row.getAverage()));
            students.merge(row.getGradeName(), row.getStudents() == null ? 0L : row.getStudents(), Math::max);
        }
        return byGrade.entrySet().stream()
                .map(e -> new ClassMarks(e.getKey(), orderedTerms(e.getValue()), students.getOrDefault(e.getKey(), 0L)))
                .sorted(Comparator.comparingInt((ClassMarks c) -> ClassMarks.order(c.gradeName())).thenComparing(ClassMarks::gradeName))
                .collect(Collectors.toList());
    }

    private static Map<String, Integer> orderedTerms(Map<String, Integer> terms) {
        Map<String, Integer> out = new java.util.LinkedHashMap<>();
        for (AssessmentTerm t : AssessmentTerm.values()) if (terms.containsKey(t.name())) out.put(t.name(), terms.get(t.name()));
        return out;
    }
}
