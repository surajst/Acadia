package com.concept.access;

import com.concept.access.data.UserFeatureAccessRepository;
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
class PersonalAccessIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private TenantOnboardingService onboarding;
    @Autowired private UserRepository users;
    @Autowired private UserFeatureAccessRepository stored;

    private UUID tenantId;
    private UUID yearId;
    private String admin;
    private String nairEmail;
    private UUID nairId;
    private String otherTeacher;
    private UUID officeId;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        admin = "pa-admin-" + suffix + "@example.com";
        TenantOnboardingService.NewSchool school = onboarding.createSchool("Person School " + suffix, "pa" + suffix,
                admin, "AdminPass123!", "Person Admin", SchoolType.SECONDARY);
        tenantId = school.tenant.getId();
        yearId = school.academicYear.getId();
        nairEmail = "pa-nair-" + suffix + "@example.com";
        nairId = person(nairEmail, UserRole.TEACHER);
        otherTeacher = "pa-other-" + suffix + "@example.com";
        person(otherTeacher, UserRole.TEACHER);
        officeId = person("pa-office-" + suffix + "@example.com", UserRole.ADMIN);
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

    private MvcResult saveFor(UUID userId, String... featureLevels) throws Exception {
        var req = post("/web/admin/roles/people/" + userId + "/save").with(user(admin).roles("ADMIN")).with(csrf());
        for (int i = 0; i < featureLevels.length; i += 2) {
            req = req.param("level." + featureLevels[i], featureLevels[i + 1]);
        }
        return mockMvc.perform(req).andExpect(status().is3xxRedirection()).andReturn();
    }

    @Test
    void oneTeacherKeepsMessagesWhenTeachersHaveItOff() throws Exception {
        mockMvc.perform(post("/web/admin/roles/save").param("role", "TEACHER").param("level.MESSAGES", "NONE")
                .with(user(admin).roles("ADMIN")).with(csrf())).andExpect(status().is3xxRedirection());
        saveFor(nairId, "MESSAGES", "FULL", "GRADEBOOK", "ROLE");

        mockMvc.perform(get("/web/teacher/messages").with(user(nairEmail).roles("TEACHER"))).andExpect(status().isOk());
        mockMvc.perform(get("/web/teacher/messages").with(user(otherTeacher).roles("TEACHER")))
                .andExpect(status().isForbidden());
        // "As their role" stores nothing.
        assertThat(stored.findByUserIdAndTenantId(nairId, tenantId)).hasSize(1);

        String access = mockMvc.perform(get("/api/mobile/user/access").with(user(nairEmail).roles("TEACHER")))
                .andReturn().getResponse().getContentAsString();
        assertThat(access).contains("\"MESSAGES\":\"FULL\"");

        String list = mockMvc.perform(get("/web/admin/roles/people").with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(list).contains(nairEmail, "1 exception").doesNotContain(admin);

        String page = mockMvc.perform(get("/web/admin/roles/people/" + nairId).with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(page).contains("data-perm=\"MESSAGES\"", "As their role (Off)")
                .doesNotContain("data-perm=\"FEE_LEDGER\"");

        // Clear puts them back with the rest of their role.
        mockMvc.perform(post("/web/admin/roles/people/" + nairId + "/clear").with(user(admin).roles("ADMIN")).with(csrf()))
                .andExpect(status().is3xxRedirection());
        mockMvc.perform(get("/web/teacher/messages").with(user(nairEmail).roles("TEACHER")))
                .andExpect(status().isForbidden());
    }

    @Test
    void fullAdminsHaveNoExceptions() throws Exception {
        UUID adminId = users.findByEmail(admin).orElseThrow().getId();
        MvcResult res = saveFor(officeId, "TIMETABLE", "NONE");
        assertThat(String.valueOf(res.getFlashMap().get("error"))).contains("principals, teachers");
        assertThat(stored.findByTenantId(tenantId)).isEmpty();
        mockMvc.perform(get("/web/admin/roles/people/" + adminId).with(user(admin).roles("ADMIN")))
                .andExpect(status().is3xxRedirection());
    }

    @Test
    void anExceptionCannotHandOutWhatTheAccountLacks() throws Exception {
        saveFor(nairId, "FEE_LEDGER", "FULL", "ROLES_PERMISSIONS", "FULL");
        assertThat(stored.findByUserIdAndTenantId(nairId, tenantId)).isEmpty();
    }

    @Test
    void changingSomeonesRoleClearsTheirExceptions() throws Exception {
        saveFor(nairId, "MESSAGES", "NONE");
        assertThat(stored.findByUserIdAndTenantId(nairId, tenantId)).hasSize(1);

        MvcResult created = mockMvc.perform(post("/web/admin/roles/custom/create").param("name", "Coach")
                .param("reach", "OWN_CLASSES").with(user(admin).roles("ADMIN")).with(csrf())).andReturn();
        String roleUrl = created.getResponse().getRedirectedUrl();
        MvcResult added = mockMvc.perform(post(roleUrl + "/members/add").param("userId", nairId.toString())
                .with(user(admin).roles("ADMIN")).with(csrf())).andReturn();
        assertThat(String.valueOf(added.getFlashMap().get("saved"))).contains("exceptions were cleared");
        assertThat(stored.findByUserIdAndTenantId(nairId, tenantId)).isEmpty();
    }

    @Test
    void membersOfCustomRolesAreListedUnderTheirRole() throws Exception {
        MvcResult created = mockMvc.perform(post("/web/admin/roles/custom/create").param("name", "Accountant")
                .param("reach", "WHOLE_SCHOOL").with(user(admin).roles("ADMIN")).with(csrf())).andReturn();
        String roleUrl = created.getResponse().getRedirectedUrl();
        mockMvc.perform(post(roleUrl + "/members/add").param("userId", officeId.toString())
                .with(user(admin).roles("ADMIN")).with(csrf()));

        String page = mockMvc.perform(get("/web/admin/roles/people/" + officeId).with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(page).contains("Accountant", "data-perm=\"TIMETABLE\"").doesNotContain("data-perm=\"SCHOOL_MANAGEMENT\"");

        saveFor(officeId, "TIMETABLE", "VIEW");
        User office = users.findById(officeId).orElseThrow();
        mockMvc.perform(get("/web/admin/timetable").with(user(office.getEmail()).roles("ADMIN")))
                .andExpect(status().isOk());
        mockMvc.perform(get("/web/admin/fees").with(user(office.getEmail()).roles("ADMIN")))
                .andExpect(status().isForbidden());
    }
}
