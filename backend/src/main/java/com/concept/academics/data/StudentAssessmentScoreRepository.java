package com.concept.academics.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface StudentAssessmentScoreRepository extends JpaRepository<StudentAssessmentScore, UUID> {
    List<StudentAssessmentScore> findByStudentId(UUID studentId);
    List<StudentAssessmentScore> findByAssessmentId(UUID assessmentId);
    Optional<StudentAssessmentScore> findByStudentIdAndAssessmentId(UUID studentId, UUID assessmentId);

    /** Average percentage per grade and term across one school's graded assessments. */
    @Query("SELECT a.classSection.gradeName AS gradeName, a.term AS term, "
         + "AVG(100.0 * s.score / a.maxScore) AS average, COUNT(DISTINCT s.student.id) AS students "
         + "FROM StudentAssessmentScore s JOIN s.assessment a "
         + "WHERE a.tenantId = :tenantId AND a.maxScore > 0 "
         + "GROUP BY a.classSection.gradeName, a.term")
    List<GradeTermAverage> averageByGradeAndTerm(@Param("tenantId") UUID tenantId);
}
