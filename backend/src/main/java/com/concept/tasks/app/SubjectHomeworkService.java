package com.concept.tasks.app;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.concept.academics.app.AssessmentService;
import com.concept.assignment.app.ClassSubjects;
import com.concept.shared.data.AcademicSubmission;
import com.concept.shared.data.AcademicSubmissionRepository;
import com.concept.shared.data.Student;
import com.concept.tasks.app.TasksService.StudentTaskView;

/**
 * A student's work by subject, for the student or one of their parents:
 * gathers the class's subjects and teachers, the work set, where the student
 * is with each piece, and their marks, then hands them to {@link SubjectWork}
 * for the arranging. This class fetches; the rules live there.
 */
@Service
public class SubjectHomeworkService {

    private final TasksService tasks;
    private final ClassSubjects classSubjects;
    private final AssessmentService assessments;
    private final AcademicSubmissionRepository submissions;

    public SubjectHomeworkService(TasksService tasks, ClassSubjects classSubjects,
                                  AssessmentService assessments, AcademicSubmissionRepository submissions) {
        this.tasks = tasks;
        this.classSubjects = classSubjects;
        this.assessments = assessments;
        this.submissions = submissions;
    }

    @Transactional(readOnly = true)
    public List<SubjectWork.Summary> forStudent(Authentication auth) {
        return bySubject(tasks.signedInStudent(auth));
    }

    @Transactional(readOnly = true)
    public List<SubjectWork.Summary> forChild(UUID studentId, Authentication auth) {
        return bySubject(tasks.ownChild(studentId, auth));
    }

    private List<SubjectWork.Summary> bySubject(Student student) {
        List<SubjectWork.Subject> subjects = classSubjects.forClass(student.getClassSection(), student.getTenantId()).stream()
                .map(s -> new SubjectWork.Subject(s.code(), s.name(), s.colorHex(),
                        s.teachers().stream().map(t -> new SubjectWork.Teacher(t.userId(), t.name())).toList()))
                .toList();

        // The latest hand-in per task: when it was handed in, and what the teacher said.
        Map<UUID, AcademicSubmission> latest = new HashMap<>();
        for (AcademicSubmission s : submissions.findByStudentId(student.getId())) {
            if (s.getTeacherTaskId() == null) continue;
            latest.merge(s.getTeacherTaskId(), s, (a, b) -> later(a, b));
        }

        // Closed tasks stay: one never handed in still counts against on-time completion.
        List<SubjectWork.Work> work = tasks.tasksFor(student).stream()
                .map(v -> toWork(v, latest.get(v.id())))
                .toList();

        List<SubjectWork.Marks> marks = assessments.getSubjectPerformance(student.getId()).stream()
                .map(p -> new SubjectWork.Marks(p.subjectCode(), p.averagePercentage(), p.trend()))
                .toList();

        // The JVM runs on the school's clock (BackendApplication.useSchoolClock).
        return SubjectWork.arrange(subjects, work, marks, LocalDate.now());
    }

    private static SubjectWork.Work toWork(StudentTaskView v, AcademicSubmission s) {
        String feedback = null;
        LocalDate handedIn = null;
        if (s != null) {
            feedback = "REJECTED".equals(s.getStatus()) ? s.getRejectionReason() : s.getTeacherFeedback();
            handedIn = s.getSubmittedAt() == null ? null : s.getSubmittedAt().toLocalDate();
        }
        return new SubjectWork.Work(v.id(), v.title(), v.description(), v.subjectCode(), v.taskType(),
                v.xpReward() == null ? 0 : v.xpReward(), v.dueDate(),
                v.submissionStatus(), handedIn, feedback);
    }

    private static AcademicSubmission later(AcademicSubmission a, AcademicSubmission b) {
        Comparator<AcademicSubmission> bySubmitted = Comparator.comparing(
                AcademicSubmission::getSubmittedAt, Comparator.nullsFirst(Comparator.naturalOrder()));
        return bySubmitted.compare(a, b) >= 0 ? a : b;
    }
}
