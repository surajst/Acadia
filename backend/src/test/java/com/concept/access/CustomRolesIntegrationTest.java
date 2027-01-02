package com.concept.access;

import com.concept.access.data.UserSchoolRoleRepository;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class CustomRolesIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboarding;
    @Autowired private UserRepository users;
    @Autowired private UserSchoolRoleRepository memberships;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private jakarta.persistence.EntityManager entityManager;

    private UUID tenantId;
    private UUID yearId;
    private String admin;
    private String officeEmail;
    private UUID officeId;
    private String teacherEmail;
    private UUID teacherId;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        admin = "cr-admin-" + suffix + "@example.com";
        TenantOnboardingService.NewSchool school = onboarding.createSchool("Roles School " + suffix, "cr" + suffix,
                admin, "AdminPass123!", "Roles Admin", SchoolType.SECONDARY);
        tenantId = school.tenant.getId();
        yearId = school.academicYear.getId();
        officeEmail = "cr-office-" + suffix + "@example.com";
        officeId = person(officeEmail, UserRole.ADMIN);
        teacherEmail = "cr-teacher-" + suffix + "@example.com";
        teacherId = person(teacherEmail, UserRole.TEACHER);
    }

    private UUID person(String email, UserRole role) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenantId);
        u.setAcademicYearId(yearId);
        u.setEmail(email);
        u.setPasswordHash("irrelevant");
        u.setFullName(email);
        u.setRole(role);
        users.saveAndFlush(u);
        return u.getId();
    }

    private String asAdmin() {
        return admin;
    }

    private UUID createRole(String name, String reach) throws Exception {
        MvcResult res = mockMvc.perform(post("/web/admin/roles/custom/create")
                        .param("name", name).param("reach", reach)
                        .with(user(asAdmin()).roles("ADMIN")).with(csrf()))
                .andExpect(status().is3xxRedirection()).andReturn();
        String url = res.getResponse().getRedirectedUrl();
        assertThat(url).startsWith("/web/admin/roles/custom/");
        return UUID.fromString(url.substring("/web/admin/roles/custom/".length()));
    }

    private void setPages(UUID roleId, String... featureLevels) throws Exception {
        var req = post("/web/admin/roles/custom/" + roleId + "/pages").with(user(admin).roles("ADMIN")).with(csrf());
        for (int i = 0; i < featureLevels.length; i += 2) {
            req = req.param("level." + featureLevels[i], featureLevels[i + 1]);
        }
        mockMvc.perform(req).andExpect(status().is3xxRedirection());
    }

    private String addMember(UUID roleId, UUID userId) throws Exception {
        MvcResult res = mockMvc.perform(post("/web/admin/roles/custom/" + roleId + "/members/add")
                        .param("userId", userId.toString())
                        .with(user(admin).roles("ADMIN")).with(csrf()))
                .andExpect(status().is3xxRedirection()).andReturn();
        Object error = res.getFlashMap().get("error");
        return error == null ? null : error.toString();
    }

    @Test
    void anOfficeRoleOpensOnlyItsPages() throws Exception {
        UUID accountant = createRole("Accountant", "WHOLE_SCHOOL");
        setPages(accountant, "FEE_LEDGER", "FULL", "FEE_DEFAULTERS", "VIEW", "SCHOOL_MANAGEMENT", "FULL");
        assertThat(addMember(accountant, officeId)).isNull();

        var office = user(officeEmail).roles("ADMIN");
        mockMvc.perform(get("/web/admin/fees").with(office)).andExpect(status().isOk());
        mockMvc.perform(get("/web/admin/fees/defaulters").with(office)).andExpect(status().isOk());

        // Everything else an admin account reaches is shut, including pages the
        // form tried to hand out that a custom role cannot hold.
        mockMvc.perform(get("/web/admin/timetable").with(office)).andExpect(status().isForbidden());
        mockMvc.perform(get("/web/admin/management").with(office)).andExpect(status().isForbidden());
        mockMvc.perform(post("/web/admin/staff/add").param("fullName", "X").param("email", "x@example.com")
                .param("role", "ADMIN").with(office).with(csrf())).andExpect(status().isForbidden());
        mockMvc.perform(get("/web/admin/roles").with(office)).andExpect(status().isForbidden());
        mockMvc.perform(get("/web/admin/roles/custom/" + accountant).with(office)).andExpect(status().isForbidden());
        mockMvc.perform(get("/actuator/metrics").with(office)).andExpect(status().isForbidden());

        // Home is a page they have, and the menu shows only their pages.
        mockMvc.perform(get("/web/home").with(office)).andExpect(status().is3xxRedirection());
        String fees = mockMvc.perform(get("/web/admin/fees").with(office))
                .andReturn().getResponse().getContentAsString();
        assertThat(fees).contains("data-nav=\"FEE_LEDGER\"", "data-nav=\"FEE_DEFAULTERS\"")
                .doesNotContain("data-nav=\"TIMETABLE\"", "data-nav=\"ROLES_PERMISSIONS\"", "data-nav=\"DASHBOARD\"");

        // The full admin is untouched.
        mockMvc.perform(get("/web/admin/timetable").with(user(admin).roles("ADMIN"))).andExpect(status().isOk());

        // The app is told the same.
        String access = mockMvc.perform(get("/api/mobile/user/access").with(office))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(access).contains("\"FEE_LEDGER\":\"FULL\"", "\"TIMETABLE\":\"NONE\"");
    }

    @Test
    void movingSomeoneOutGivesThemTheirAccountBack() throws Exception {
        UUID accountant = createRole("Accountant", "WHOLE_SCHOOL");
        setPages(accountant, "FEE_LEDGER", "FULL");
        addMember(accountant, officeId);
        var office = user(officeEmail).roles("ADMIN");
        mockMvc.perform(get("/web/admin/timetable").with(office)).andExpect(status().isForbidden());

        // A role with people in it cannot be deleted.
        MvcResult refused = mockMvc.perform(post("/web/admin/roles/custom/" + accountant + "/delete")
                .with(user(admin).roles("ADMIN")).with(csrf())).andReturn();
        assertThat(String.valueOf(refused.getFlashMap().get("error"))).contains("Move everyone out");

        mockMvc.perform(post("/web/admin/roles/custom/" + accountant + "/members/" + officeId + "/remove")
                .with(user(admin).roles("ADMIN")).with(csrf())).andExpect(status().is3xxRedirection());
        mockMvc.perform(get("/web/admin/timetable").with(office)).andExpect(status().isOk());

        mockMvc.perform(post("/web/admin/roles/custom/" + accountant + "/delete")
                .with(user(admin).roles("ADMIN")).with(csrf())).andExpect(status().is3xxRedirection());
        Integer left = jdbc.queryForObject("select count(*) from school_role where tenant_id = ?", Integer.class, tenantId);
        assertThat(left).isZero();
    }

    @Test
    void theRulesOnWhoCanBeInARoleHold() throws Exception {
        UUID accountant = createRole("Accountant", "WHOLE_SCHOOL");
        UUID adminId = users.findByEmail(admin).orElseThrow().getId();

        assertThat(addMember(accountant, adminId)).contains("yourself");
        assertThat(addMember(accountant, teacherId)).contains("teacher account");
        assertThat(memberships.findByTenantId(tenantId)).isEmpty();

        // Two roles cannot share a name.
        MvcResult dup = mockMvc.perform(post("/web/admin/roles/custom/create")
                .param("name", "accountant").param("reach", "WHOLE_SCHOOL")
                .with(user(admin).roles("ADMIN")).with(csrf())).andReturn();
        assertThat(String.valueOf(dup.getFlashMap().get("error"))).contains("already has a role");
    }

    @Test
    void aTeachingRoleLimitsATeacherToItsPages() throws Exception {
        UUID coach = createRole("Sports coach", "OWN_CLASSES");
        setPages(coach, "MY_TASKS", "FULL", "DAILY_ATTENDANCE", "FULL");
        assertThat(addMember(coach, teacherId)).isNull();

        var t = user(teacherEmail).roles("TEACHER");
        mockMvc.perform(get("/web/teacher/tasks").with(t)).andExpect(status().isOk());
        mockMvc.perform(get("/web/teacher/messages").with(t)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/messages/conversations").with(t)).andExpect(status().isForbidden());
    }

    @Test
    void someoneNewCanBeInvitedStraightIntoARole() throws Exception {
        UUID frontOffice = createRole("Front office", "WHOLE_SCHOOL");
        MvcResult res = mockMvc.perform(post("/web/admin/roles/custom/" + frontOffice + "/members/invite")
                        .param("fullName", "Rekha Iyer").param("email", "rekha-" + frontOffice + "@example.com")
                        .with(user(admin).roles("ADMIN")).with(csrf()))
                .andExpect(status().is3xxRedirection()).andReturn();
        assertThat(res.getFlashMap().get("error")).isNull();
        assertThat(res.getFlashMap().get("temporaryPassword")).isNotNull();

        User rekha = users.findByEmail("rekha-" + frontOffice + "@example.com").orElseThrow();
        assertThat(rekha.getRole()).isEqualTo(UserRole.ADMIN);
        assertThat(memberships.findByUserIdAndTenantId(rekha.getId(), tenantId)).isPresent();

        String page = mockMvc.perform(get("/web/admin/roles/custom/" + frontOffice).with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(page).contains("Rekha Iyer", "Make full admin").doesNotContain(rekha.getId().toString() + "<");
    }

    @Test
    void changesAreInTheAuditLog() throws Exception {
        UUID accountant = createRole("Accountant", "WHOLE_SCHOOL");
        setPages(accountant, "FEE_LEDGER", "FULL");
        addMember(accountant, officeId);
        entityManager.flush();
        var actions = jdbc.queryForList("select action from audit_logs where tenant_id = ? and action in "
                + "('ROLE_CREATED','PERMISSIONS_UPDATED','ROLE_ASSIGNED')", String.class, tenantId);
        assertThat(actions).containsExactlyInAnyOrder("ROLE_CREATED", "PERMISSIONS_UPDATED", "ROLE_ASSIGNED");
    }
}
