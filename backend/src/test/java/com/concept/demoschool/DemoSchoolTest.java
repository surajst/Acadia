package com.concept.demoschool;

import com.concept.demoschool.app.DemoSchoolPlan;
import com.concept.demoschool.app.DemoSchoolService;
import com.concept.devtools.TenantPurgeService;
import com.concept.tenant.SchoolType;
import com.concept.tenant.TenantOnboardingService;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import com.concept.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;

/**
 * The demo school, built through the real use cases: what it holds,
 * that the logins work with the configured password, that a reset rebuilds it
 * without touching any other school, and that the purge refuses a real school.
 *
 * <p>Each test builds the demo inside its own transaction, which is rolled back,
 * so the shared test database never keeps a demo school for other tests to trip on.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {"app.dev-mode=true", "app.demo-school.password=demo-test-pass-2026",
        "app.demo-school.build-on-startup=false"})
@Transactional
class DemoSchoolTest {

    private static final String PASSWORD = "demo-test-pass-2026";

    @Autowired private DemoSchoolService demoSchool;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private TenantPurgeService purge;
    @Autowired private TenantOnboardingService onboarding;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private MockMvc mvc;
    @Autowired private com.concept.academics.app.AssessmentService assessmentsForCharts;
    @Autowired private com.concept.tenup.app.TenupChapterCatalog tenupChapters;
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager em;

    @org.junit.jupiter.api.BeforeEach
    void buildTheDemo() {
        demoSchool.reset(PASSWORD);
        em.flush();
        em.clear();
    }

    private int count(String table, UUID tenantId) {
        em.flush();
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE tenant_id = ?", Integer.class, tenantId);
    }

    @Test
    void theDemoSchoolIsFullAndItsLoginsWork() {
        UUID demo = demoSchool.demoTenantId().orElseThrow();
        assertEquals(DemoSchoolPlan.SCHOOL_NAME, tenantRepository.findById(demo).orElseThrow().getName());
        assertTrue(demoSchool.ensure(PASSWORD).isEmpty(), "a restart builds nothing when it exists");

        assertEquals(40, count("students", demo));
        assertEquals(4, count("class_sections", demo));
        assertEquals(4 * 5 * 5, count("timetable_entries", demo));
        assertEquals(4 * DemoSchoolPlan.HOMEWORK.size(), count("teacher_tasks", demo));
        assertEquals(4 * DemoSchoolPlan.TESTS.size(), count("assessments", demo));
        assertEquals(40 * DemoSchoolPlan.ATTENDANCE_DAYS, count("attendance", demo));
        assertEquals(40 * 3, count("fee_invoices", demo));
        assertEquals(DemoSchoolPlan.ENQUIRIES.size() + 2, count("admission_enquiries", demo));
        assertEquals(DemoSchoolPlan.DAILY_HABITS.size(), count("daily_quests", demo));
        // A Maths syllabus for each class, named as TenUp names its chapters, so
        // every topic is one TenUp can open where the school has it switched on.
        for (int standard : new int[] {6, 7, 8}) {
            List<String> chapters = tenupChapters.chapters().stream().filter(c -> c.grade() == standard)
                    .map(com.concept.tenup.app.TenupChapterCatalog.Chapter::name).toList();
            assertFalse(chapters.isEmpty(), "TenUp lists chapters for Class " + standard);
            List<String> topics = jdbc.queryForList("select topic_name from curriculums where tenant_id = ? and standard = ? "
                    + "and subject_type = 'MATHEMATICS' order by topic_order", String.class, demo, standard);
            assertEquals(chapters, topics, "Class " + standard + "'s Maths syllabus");
            for (String t : topics) {
                assertTrue(tenupChapters.match("MATHEMATICS", standard, t, null).isPresent(), t + " matches a TenUp chapter");
            }
        }

        for (String login : new String[]{"admin", "principal", "teacher", "arjun", "parent"}) {
            User u = userRepository.findByEmail(DemoSchoolPlan.email(login)).orElseThrow();
            assertEquals(demo, u.getTenantId(), login);
            assertTrue(passwordEncoder.matches(PASSWORD, u.getPasswordHash()), login + " signs in with the demo password");
        }
        Integer checked = jdbc.queryForObject("SELECT COUNT(*) FROM academic_submissions s JOIN students st ON st.id = s.student_id "
                + "WHERE st.tenant_id = ? AND s.status = 'APPROVED' AND s.teacher_feedback IS NOT NULL", Integer.class, demo);
        assertEquals(DemoSchoolPlan.CHECKED.size(), checked, "Arjun's checked work carries his teacher's comments");
        Integer overdue = jdbc.queryForObject("SELECT COUNT(*) FROM fee_invoices WHERE tenant_id = ? AND status <> 'PAID'",
                Integer.class, demo);
        assertTrue(overdue > 40 && overdue < 80, "Term 3 unpaid for all, Term 2 for a few: " + overdue);
        Integer pastDueUnpaid = jdbc.queryForObject("SELECT COUNT(*) FROM fee_invoices WHERE tenant_id = ? "
                + "AND status <> 'PAID' AND due_date < CURRENT_DATE", Integer.class, demo);
        assertTrue(pastDueUnpaid > 0, "the defaulters list has someone on it");
    }

    @Test
    void aResetRebuildsTheDemoAndLeavesOtherSchoolsAlone() {
        UUID realSchool = onboarding.createSchool("Riverside Academy", "riverside-" + UUID.randomUUID().toString().substring(0, 6),
                "head-" + UUID.randomUUID().toString().substring(0, 6) + "@riverside.example", "irrelevant-pass",
                "Head Teacher", SchoolType.SECONDARY).tenant.getId();
        int realUsers = count("users", realSchool);
        UUID before = demoSchool.demoTenantId().orElseThrow();

        DemoSchoolService.Built rebuilt = demoSchool.reset(PASSWORD);
        em.flush();
        em.clear();

        assertNotEquals(before, rebuilt.tenantId());
        assertFalse(tenantRepository.findById(before).isPresent(), "the old demo is gone");
        assertEquals(0, count("students", before));
        assertEquals(40, count("students", rebuilt.tenantId()));
        assertEquals(realUsers, count("users", realSchool), "a real school is untouched");
        assertTrue(tenantRepository.findById(realSchool).isPresent());
    }

    @Test
    void thePurgeRefusesARealSchool() {
        UUID realSchool = onboarding.createSchool("Hillside School", "hillside-" + UUID.randomUUID().toString().substring(0, 6),
                "office-" + UUID.randomUUID().toString().substring(0, 6) + "@hillside.example", "irrelevant-pass",
                "Office", SchoolType.SECONDARY).tenant.getId();
        em.flush();
        assertThrows(IllegalStateException.class, () -> purge.purgeDemoSchool(realSchool));
        assertTrue(tenantRepository.findById(realSchool).isPresent());
        assertEquals(1, count("users", realSchool));
    }

    @Test
    void thePrincipalSeesMarksByClassAndTheParentSeesEachTest() throws Exception {
        mvc.perform(get("/web/admin/dashboard").with(user(DemoSchoolPlan.email("principal")).roles("PRINCIPAL")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-testid=\"marks-chart\"")))
                .andExpect(content().string(containsString("Average marks by class.")))
                .andExpect(content().string(not(containsString("data-testid=\"marks-empty\""))));
        mvc.perform(get("/web/admin/dashboard").with(user(DemoSchoolPlan.email("admin")).roles("ADMIN")))
                .andExpect(content().string(not(containsString("data-testid=\"marks-by-class\""))));

        UUID arjun = jdbc.queryForObject("select st.id from students st where st.tenant_id = ? and lower(st.first_name) = 'arjun'",
                UUID.class, demoSchool.demoTenantId().orElseThrow());
        List<com.concept.academics.app.SubjectPerformance> perf = assessmentsForCharts.getSubjectPerformance(arjun);
        assertFalse(perf.isEmpty(), "Arjun has marks");
        for (com.concept.academics.app.SubjectPerformance p : perf) {
            assertEquals(p.trend().size(), p.points().size(), p.subjectCode() + ": a point per test");
            assertTrue(p.points().stream().allMatch(pt -> pt.date() != null && pt.title() != null), "each point has a title and date");
        }
    }

    @Test
    void theDemoSaysSoAndOnlyItsAdminCanResetIt() throws Exception {
        mvc.perform(get("/web/admin/dashboard").with(user(DemoSchoolPlan.email("admin")).roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("data-demo-banner")))
                .andExpect(content().string(containsString("Reset demo data")))
                .andExpect(content().string(not(containsString("data-email-warning"))));

        String realAdmin = "admin-" + UUID.randomUUID().toString().substring(0, 6) + "@lakeview.example";
        onboarding.createSchool("Lakeview School", "lakeview-" + UUID.randomUUID().toString().substring(0, 6),
                realAdmin, "irrelevant-pass", "Admin", SchoolType.SECONDARY);
        mvc.perform(get("/web/admin/dashboard").with(user(realAdmin).roles("ADMIN")))
                .andExpect(content().string(not(containsString("data-demo-banner"))));
        mvc.perform(post("/web/admin/demo/reset").with(csrf()).with(user(realAdmin).roles("ADMIN")))
                .andExpect(status().isForbidden());

        UUID before = demoSchool.demoTenantId().orElseThrow();
        mvc.perform(post("/web/admin/demo/reset").with(csrf()).with(user(DemoSchoolPlan.email("admin")).roles("ADMIN")))
                .andExpect(redirectedUrl("/login?demoReset"));
        assertNotEquals(before, demoSchool.demoTenantId().orElseThrow());
    }
}
