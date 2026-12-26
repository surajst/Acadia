package com.concept.academics.app;

import com.concept.academics.data.AssessmentTerm;
import com.concept.academics.data.GradeTermAverage;
import com.concept.academics.data.StudentAssessmentScoreRepository;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

class MarksByClassTest {

    private static GradeTermAverage row(String grade, AssessmentTerm term, double avg, long students) {
        return new GradeTermAverage() {
            public String getGradeName() { return grade; }
            public AssessmentTerm getTerm() { return term; }
            public Double getAverage() { return avg; }
            public Long getStudents() { return students; }
        };
    }

    private AssessmentService service(List<GradeTermAverage> rows) {
        StudentAssessmentScoreRepository repo = Mockito.mock(StudentAssessmentScoreRepository.class);
        when(repo.averageByGradeAndTerm(any())).thenReturn(rows);
        AssessmentService s = new AssessmentService();
        ReflectionTestUtils.setField(s, "scoreRepository", repo);
        return s;
    }

    @Test
    void gradesComeInClassOrderWithTermsInOrderAndRoundedAverages() {
        List<ClassMarks> marks = service(List.of(
                row("Grade 10", AssessmentTerm.TERM1, 70.4, 30),
                row("Grade 6", AssessmentTerm.TERM2, 81.6, 28),
                row("Grade 6", AssessmentTerm.TERM1, 77.5, 31),
                row("Nursery", AssessmentTerm.TERM1, 90, 12))).marksByClass(UUID.randomUUID());

        assertThat(marks).extracting(ClassMarks::gradeName).containsExactly("Grade 6", "Grade 10", "Nursery");
        assertThat(marks.get(0).averages()).containsExactly(
                java.util.Map.entry("TERM1", 78), java.util.Map.entry("TERM2", 82));
        assertThat(marks.get(0).students()).isEqualTo(31);
    }

    @Test
    void noTenantOrNoMarksGivesNothing() {
        assertThat(service(List.of()).marksByClass(UUID.randomUUID())).isEmpty();
        assertThat(service(List.of(row("Grade 6", AssessmentTerm.TERM1, 70, 3))).marksByClass(null)).isEmpty();
    }
}
