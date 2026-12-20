package com.concept.demoschool.data;

import com.concept.shared.data.AcademicSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Finds the submission a demo pupil just made, so a teacher's comment can be
 * put on it. Keyed by the pupil, who belongs to the demo school, and the task.
 */
@Repository
public interface DemoSubmissionRepository extends JpaRepository<AcademicSubmission, UUID> {

    Optional<AcademicSubmission> findFirstByStudentIdAndTeacherTaskId(UUID studentId, UUID teacherTaskId);
}
