package com.concept.access;

import com.concept.access.data.RoleFeatureAccessRepository;
import com.concept.tenant.SchoolType;
import com.concept.tenant.TenantOnboardingService;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class RolesPermissionsIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboarding;
    @Autowired private UserRepository users;
    @Autowired private RoleFeatureAccessRepository stored;
    @Autowired private JdbcTemplate jdbc;

    private UUID tenantId;
    private String admin;
    private String principal;
    private String teacher;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        admin = "perm-admin-" + suffix + "@example.com";
        TenantOnboardingService.NewSchool school = onboarding.createSchool("Perm School " + suffix, "perm" + suffix,
                admin, "AdminPass123!", "Perm Admin", SchoolType.SECONDARY);
        tenantId = school.tenant.getId();
        principal = person("perm-head-" + suffix + "@example.com", UserRole.PRINCIPAL, school.academicYear.getId());
        teacher = person("perm-teacher-" + suffix + "@example.com", UserRole.TEACHER, school.academicYear.getId());
    }

    private String person(String email, UserRole role, UUID yearId) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenantId);
        u.setAcademicYearId(yearId);
        u.setEmail(email);
        u.setPasswordHash("irrelevant");
        u.setFullName(email);
        u.setRole(role);
        users.saveAndFlush(u);
        return email;
    }

    private void saveAsAdmin(String role, String... featureLevels) throws Exception {
        var req = post("/web/admin/roles/save").param("role", role)
                .with(user(admin).roles("ADMIN")).with(csrf());
        for (int i = 0; i < featureLevels.length; i += 2) {
            req = req.param("level." + featureLevels[i], featureLevels[i + 1]);
        }
        mockMvc.perform(req).andExpect(redirectedUrl("/web/admin/roles?role=" + role));
    }

    @Test
    void theAdminSeesTheGridForEachRole() throws Exception {
        String html = mockMvc.perform(get("/web/admin/roles").with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(html).contains("data-perm=\"FEE_LEDGER\"", "data-perm=\"AUDIT_LOG\"", "data-role-tab=\"TEACHER\"");

        String teacherTab = mockMvc.perform(get("/web/admin/roles").param("role", "TEACHER")
                        .with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(teacherTab).contains("data-perm=\"DAILY_ATTENDANCE\"", "data-perm=\"MESSAGES\"");
    }

    @Test
    void viewOnlyAndOffAreEnforcedOnTheServerAndInTheMenu() throws Exception {
        saveAsAdmin("PRINCIPAL", "FEE_LEDGER", "VIEW", "FEE_COLLECTIONS", "NONE");

        mockMvc.perform(get("/web/admin/fees").with(user(principal).roles("PRINCIPAL")))
                .andExpect(status().isOk());
        mockMvc.perform(post("/web/admin/fees/due-dates/recalculate")
                        .with(user(principal).roles("PRINCIPAL")).with(csrf()))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/web/admin/fees/collections").with(user(principal).roles("PRINCIPAL")))
                .andExpect(status().isForbidden());

        String dashboard = mockMvc.perform(get("/web/admin/dashboard").with(user(principal).roles("PRINCIPAL")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(dashboard).contains("data-nav=\"FEE_LEDGER\"").doesNotContain("data-nav=\"FEE_COLLECTIONS\"");

        Integer logged = jdbc.queryForObject(
                "select count(*) from audit_logs where tenant_id = ? and action = 'PERMISSIONS_UPDATED'",
                Integer.class, tenantId);
        assertThat(logged).isEqualTo(1);
    }

    @Test
    void aTeacherWithAttendanceOffIsRefusedThePageAndItsApi() throws Exception {
        saveAsAdmin("TEACHER", "DAILY_ATTENDANCE", "NONE");
        mockMvc.perform(get("/web/teacher/attendance").with(user(teacher).roles("TEACHER")))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/teacher/attendance/summary").with(user(teacher).roles("TEACHER")))
                .andExpect(status().isForbidden());
        // Other pages are untouched.
        mockMvc.perform(get("/web/teacher/tasks").with(user(teacher).roles("TEACHER")))
                .andExpect(status().isOk());
    }

    @Test
    void theAppIsToldWhatIsOff() throws Exception {
        saveAsAdmin("TEACHER", "MESSAGES", "NONE", "MY_TASKS", "VIEW");
        String json = mockMvc.perform(get("/api/mobile/user/access").with(user(teacher).roles("TEACHER")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json).contains("\"MESSAGES\":\"NONE\"", "\"MY_TASKS\":\"VIEW\"",
                "\"DAILY_ATTENDANCE\":\"FULL\"", "\"FEE_LEDGER\":\"NONE\"");
    }

    @Test
    void aFormCannotGrantMoreThanARoleHasOrTouchAdmins() throws Exception {
        saveAsAdmin("PRINCIPAL", "TIMETABLE", "NONE", "FEE_LEDGER", "FULL", "MY_PREFERENCES", "NONE");
        assertThat(stored.findByTenantId(tenantId)).isEmpty();

        mockMvc.perform(post("/web/admin/roles/save").param("role", "ADMIN").param("level.FEE_LEDGER", "NONE")
                        .with(user(admin).roles("ADMIN")).with(csrf()))
                .andExpect(redirectedUrl("/web/admin/roles"));
        assertThat(stored.findByTenantId(tenantId)).isEmpty();
    }

    @Test
    void savingAColumnReplacesItsEarlierChoices() throws Exception {
        saveAsAdmin("PRINCIPAL", "FEE_LEDGER", "NONE");
        saveAsAdmin("PRINCIPAL", "AUDIT_LOG", "VIEW");
        assertThat(stored.findByTenantId(tenantId)).extracting(r -> r.getFeatureKey()).containsExactly("AUDIT_LOG");
    }

    @Test
    void onlyAdminsCanOpenRolesAndPermissions() throws Exception {
        mockMvc.perform(get("/web/admin/roles").with(user(principal).roles("PRINCIPAL")))
                .andExpect(status().isForbidden());
    }
}
