package com.concept.tasks;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import com.concept.academics.data.Subject;
import com.concept.academics.data.SubjectRepository;
import com.concept.assignment.data.SubjectAssignment;
import com.concept.assignment.data.SubjectAssignmentRepository;
import com.concept.shared.data.AcademicSubmission;
import com.concept.shared.data.AcademicSubmissionRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.ParentRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tasks.app.SubjectHomeworkService;
import com.concept.tasks.app.SubjectWork;
import com.concept.tasks.app.TasksException;
import com.concept.tasks.app.TasksService;
import com.concept.tasks.data.TaskType;
import com.concept.tasks.data.TeacherTask;
import com.concept.tasks.data.TeacherTaskRepository;
import com.concept.tenant.AcademicYear;
import com.concept.tenant.AcademicYearRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;

/**
 * A student's work by subject, through the database: the class's subjects
 * and teachers from the timetable assignments, work matched to them, the
 * teacher's comment on approved work, and the parent's view of the same.
 */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class SubjectHomeworkServiceTest {

    @Autowired private TenantRepository tenantRepository;
    @Autowired private AcademicYearRepository academicYearRepository;
    @Autowired private ClassSectionRepository classSectionRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ParentRepository parentRepository;
    @Autowired private SubjectRepository subjectRepository;
    @Autowired private SubjectAssignmentRepository assignmentRepository;
    @Autowired private TeacherTaskRepository taskRepository;
    @Autowired private AcademicSubmissionRepository submissionRepository;
    @Autowired private SubjectHomeworkService service;
    @Autowired private TasksService tasksService;

    private String suffix;
    private UUID tenantId;
    private UUID yearId;
    private Student aaravPupil;
    private Authentication aarav;
    private Authentication aaravParent;
    private Authentication otherParent;
    private User priya;

    @BeforeEach
    void setup() {
        suffix = UUID.randomUUID().toString().substring(0, 8);
        tenantId = school();
        ClassSection sixA = section("Grade 6", "A");
        User aaravUser = person("aarav", UserRole.STUDENT);
        aaravPupil = pupil("Aarav", sixA, aaravUser.getId());
        aarav = auth(aaravUser.getEmail(), "STUDENT");
        aaravParent = auth(guardian("rakesh", aaravPupil).getEmail(), "PARENT");
        Student diya = pupil("Diya", sixA, person("diya", UserRole.STUDENT).getId());
        otherParent = auth(guardian("meera", diya).getEmail(), "PARENT");

        priya = person("priya", UserRole.TEACHER);
        catalogue("MATH", "Mathematics", 1);
        catalogue("SCIENCE", "Science", 2);
        teaches(priya, sixA, "Mathematics");
        teaches(person("ravi", UserRole.TEACHER), sixA, "Science");
    }

    @Test
    void theStudentSeesEverySubjectWithItsTeacherAndWorkWithFeedback() {
        TeacherTask fractions = task("Fractions worksheet", "MATH", TaskType.HOMEWORK, LocalDate.now().minusDays(1));
        AcademicSubmission handIn = handIn(fractions, LocalDate.now().minusDays(2));
        tasksService.approveXp(handIn.getId(), "  Neat working, Aarav!  ", tenantId);

        List<SubjectWork.Summary> subjects = service.forStudent(aarav);
        assertEquals(List.of("MATH", "SCIENCE"), subjects.stream().map(SubjectWork.Summary::code).toList());

        SubjectWork.Summary math = subjects.get(0);
        assertEquals("Mathematics", math.name());
        assertEquals("priya", math.teachers().get(0).name());
        assertEquals(priya.getId(), math.teachers().get(0).userId(), "the id messaging uses");
        assertEquals(1, math.checked());
        assertEquals(30, math.pointsEarned());
        assertEquals(100, math.completionRate(), "handed in before it was due");
        assertEquals("Neat working, Aarav!", math.work().get(0).feedback());

        SubjectWork.Summary science = subjects.get(1);
        assertEquals(0, science.toDo(), "a subject with nothing set still shows");
    }

    @Test
    void aParentSeesTheirChildsSubjectsAndNoOneElses() {
        task("Plants project", "SCIENCE", TaskType.PROJECT, LocalDate.now().plusDays(5));
        List<SubjectWork.Summary> subjects = service.forChild(aaravPupil.getId(), aaravParent);
        SubjectWork.Summary science = subjects.stream().filter(s -> s.code().equals("SCIENCE")).findFirst().orElseThrow();
        assertEquals(1, science.toDo());
        assertEquals("PROJECT", science.work().get(0).type());
        assertNotNull(science.nextDue());
        assertThrows(TasksException.class, () -> service.forChild(aaravPupil.getId(), otherParent));
    }

    @Test
    void aTooLongCommentIsRefused() {
        TeacherTask t = task("Long", "MATH", TaskType.HOMEWORK, LocalDate.now().plusDays(1));
        AcademicSubmission s = handIn(t, LocalDate.now());
        assertThrows(TasksException.class, () -> tasksService.approveXp(s.getId(), "x".repeat(1001), tenantId));
    }

    private TeacherTask task(String title, String subject, TaskType type, LocalDate due) {
        TeacherTask task = new TeacherTask();
        task.setId(UUID.randomUUID());
        task.setTenantId(tenantId);
        task.setAcademicYearId(yearId);
        task.setTitle(title);
        task.setSubjectCode(subject);
        task.setTaskType(type);
        task.setStandard(6);
        task.setAssignedToClass(false);
        task.setStudentId(aaravPupil.getId());
        task.setCreatedByTeacherId(priya.getId());
        task.setXpReward(30);
        task.setDueDate(due);
        task.setTaskStatus("ACTIVE");
        task.setCreatedAt(LocalDateTime.now());
        return taskRepository.saveAndFlush(task);
    }

    private AcademicSubmission handIn(TeacherTask task, LocalDate on) {
        AcademicSubmission s = new AcademicSubmission(aaravPupil.getId(), task.getTitle(), task.getXpReward());
        s.setId(UUID.randomUUID());
        s.setTeacherTaskId(task.getId());
        s.setSubmittedAt(on.atTime(10, 0));
        return submissionRepository.saveAndFlush(s);
    }

    private void catalogue(String code, String name, int order) {
        Subject s = new Subject();
        s.setId(UUID.randomUUID());
        s.setTenantId(tenantId);
        s.setAcademicYearId(yearId);
        s.setCode(code);
        s.setDisplayName(name);
        s.setSortOrder(order);
        s.setActive(true);
        subjectRepository.saveAndFlush(s);
    }

    private void teaches(User teacher, ClassSection section, String subject) {
        SubjectAssignment a = new SubjectAssignment();
        a.setId(UUID.randomUUID());
        a.setTenantId(tenantId);
        a.setAcademicYearId(yearId);
        a.setTeacher(teacher);
        a.setClassSection(section);
        a.setSubjectName(subject);
        assignmentRepository.saveAndFlush(a);
    }

    private UUID school() {
        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        tenant.setName("Home features school");
        tenant.setSubdomain("home-" + suffix);
        tenant.setActive(true);
        tenant.setCreatedAt(Instant.now());
        UUID id = tenantRepository.saveAndFlush(tenant).getId();
        AcademicYear year = new AcademicYear();
        year.setId(UUID.randomUUID());
        year.setTenantId(id);
        year.setName("2026-27");
        year.setStartDate(LocalDate.now().minusMonths(3));
        year.setEndDate(LocalDate.now().plusMonths(9));
        year.setCurrent(true);
        yearId = academicYearRepository.saveAndFlush(year).getId();
        return id;
    }

    private ClassSection section(String grade, String name) {
        ClassSection cs = new ClassSection();
        cs.setId(UUID.randomUUID());
        cs.setTenantId(tenantId);
        cs.setAcademicYearId(yearId);
        cs.setGradeName(grade);
        cs.setSectionName(name);
        return classSectionRepository.saveAndFlush(cs);
    }

    private User person(String name, UserRole role) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenantId);
        u.setAcademicYearId(yearId);
        u.setEmail(name + "-" + suffix + "@example.com");
        u.setPasswordHash("irrelevant");
        u.setFullName(name);
        u.setRole(role);
        return userRepository.saveAndFlush(u);
    }

    private Student pupil(String first, ClassSection in, UUID userId) {
        Student s = new Student();
        s.setId(UUID.randomUUID());
        s.setTenantId(tenantId);
        s.setAcademicYearId(yearId);
        s.setFirstName(first);
        s.setLastName("Verma");
        s.setClassSection(in);
        s.setUserId(userId);
        return studentRepository.saveAndFlush(s);
    }

    private User guardian(String name, Student child) {
        User u = person(name, UserRole.PARENT);
        Parent p = new Parent();
        p.setId(UUID.randomUUID());
        p.setTenantId(tenantId);
        p.setAcademicYearId(yearId);
        p.setFirstName(name);
        p.setLastName("Verma");
        p.setUserId(u.getId());
        p = parentRepository.saveAndFlush(p);
        child.getParents().add(p);
        studentRepository.saveAndFlush(child);
        return u;
    }

    private static Authentication auth(String email, String role) {
        return new UsernamePasswordAuthenticationToken(email, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
