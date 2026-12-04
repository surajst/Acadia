package com.concept.family;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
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

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.family.app.DailyQuestService;
import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyService;
import com.concept.parent.app.AssignQuestRequest;
import com.concept.parent.app.ParentService;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.ParentRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.student.app.StudentService;
import com.concept.tasks.app.TasksService.StudentTaskView;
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
 * The home features -- quests, daily quests, the parent's store -- for a
 * school's parents and children, and a school parent seeing their child's
 * homework. School points stay with the school: the home store spends only
 * what home earned.
 */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class SchoolHomeFeaturesTest {

    @Autowired private TenantRepository tenantRepository;
    @Autowired private AcademicYearRepository academicYearRepository;
    @Autowired private ClassSectionRepository classSectionRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ParentRepository parentRepository;
    @Autowired private StudentMetricRepository metricRepository;
    @Autowired private TeacherTaskRepository taskRepository;
    @Autowired private TasksService tasksService;
    @Autowired private ParentService parentService;
    @Autowired private StudentService studentService;
    @Autowired private FamilyEngagementService engagement;
    @Autowired private DailyQuestService daily;
    @Autowired private FamilyService familyService;

    private String suffix;
    private UUID tenantId;
    private UUID yearId;
    private Student aaravPupil;
    private Student diyaPupil;
    private Authentication aarav;
    private Authentication aaravParent;
    private Authentication diyaParent;

    @BeforeEach
    void setup() {
        suffix = UUID.randomUUID().toString().substring(0, 8);
        tenantId = school();
        ClassSection sixA = section("Grade 6", "A");
        User aaravUser = person("aarav", UserRole.STUDENT);
        aaravPupil = pupil("Aarav", sixA, aaravUser.getId());
        aarav = auth(aaravUser.getEmail(), "STUDENT");
        diyaPupil = pupil("Diya", sixA, person("diya", UserRole.STUDENT).getId());
        aaravParent = auth(guardian("rakesh", aaravPupil).getEmail(), "PARENT");
        diyaParent = auth(guardian("meera", diyaPupil).getEmail(), "PARENT");
    }

    @Test
    void aParentSeesTheirOwnChildsHomeworkOnly() {
        TeacherTask task = new TeacherTask();
        task.setId(UUID.randomUUID());
        task.setTenantId(tenantId);
        task.setAcademicYearId(yearId);
        task.setTitle("Fractions worksheet");
        task.setSubjectCode("MATHEMATICS");
        task.setTaskType(TaskType.HOMEWORK);
        task.setStandard(6);
        task.setAssignedToClass(false);
        task.setStudentId(aaravPupil.getId());
        task.setCreatedByTeacherId(UUID.randomUUID());
        task.setXpReward(30);
        task.setDueDate(LocalDate.now().plusDays(1));
        task.setTaskStatus("ACTIVE");
        task.setCreatedAt(LocalDateTime.now());
        taskRepository.saveAndFlush(task);

        @SuppressWarnings("unchecked")
        List<StudentTaskView> seen = (List<StudentTaskView>) tasksService.childTasks(aaravPupil.getId(), aaravParent);
        assertTrue(seen.stream().anyMatch(t -> "Fractions worksheet".equals(t.title()) && "MATHEMATICS".equals(t.subjectCode())),
                "the parent sees the homework, with its subject");
        assertThrows(TasksException.class, () -> tasksService.childTasks(aaravPupil.getId(), diyaParent),
                "another child's parent does not");
    }

    @Test
    void aSchoolParentRunsHomeQuestsAndTheStoreSpendsOnlyHomeXp() {
        // 500 school points from teachers, nothing from home yet.
        StudentMetric m = new StudentMetric();
        m.setId(UUID.randomUUID());
        m.setStudent(aaravPupil);
        m.setTenantId(tenantId);
        m.setAcademicYearId(yearId);
        m.setSchoolXp(500);
        m.setParentXp(0);
        m.setActiveStreak(0);
        metricRepository.saveAndFlush(m);

        engagement.addItem(new FamilyEngagementService.StoreItemRequest(
                aaravPupil.getId(), "Extra screen time", "📱", 100, false), aaravParent);
        UUID itemId = (UUID) ((Map<?, ?>) ((List<?>) engagement.parentStore(aaravPupil.getId(), aaravParent)
                .get("items")).get(0)).get("id");
        assertEquals(0, ((Number) engagement.kidStore(aarav).get("balance")).intValue(),
                "school points aren't spendable in the home store");
        assertThrows(FamilyException.class, () -> engagement.buy(itemId, aarav));

        // A home quest earns home XP, which the store can spend.
        AssignQuestRequest req = new AssignQuestRequest();
        req.setStudentId(aaravPupil.getId());
        req.setTitle("Help cook dinner");
        req.setXpReward(120);
        UUID questId = (UUID) parentService.assignQuestApi(req, aaravParent).get("questId");
        studentService.claimQuestApi(questId, aarav);
        parentService.approveQuestApi(questId, aaravParent);
        engagement.buy(itemId, aarav);
        StudentMetric after = metricRepository.findByStudentId(aaravPupil.getId()).orElseThrow();
        assertEquals(20, after.getParentXp());
        assertEquals(500, after.getSchoolXp(), "school points are untouched");

        // The parent's Home side lists their child, with the home balance only.
        List<Map<String, Object>> kids = familyService.children(aaravParent);
        assertEquals(1, kids.size());
        assertEquals("Aarav", kids.get(0).get("firstName"));
        assertEquals(20, ((Number) kids.get(0).get("balance")).intValue());
        // But a school's children are the school's to add and remove.
        assertThrows(FamilyException.class, () -> familyService.addChild(
                new FamilyService.ChildRequest("Kiran", null, null, "kiran" + suffix, "2468"), aaravParent));

        // Daily quests too.
        daily.create(new DailyQuestService.CreateRequest(aaravPupil.getId(), "Read 20 pages", null, 10, 21, 100, false, 0),
                aaravParent);
        assertEquals(1, daily.mine(aarav).size());
        assertThrows(FamilyException.class, () -> daily.forChild(aaravPupil.getId(), diyaParent),
                "not another child's parent");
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
