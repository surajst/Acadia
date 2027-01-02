package com.concept.nursery;

import com.concept.tenant.SchoolType;
import com.concept.tenant.TenantOnboardingService;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {"app.dev-mode=true", "DEMO_ADMIN_PASSWORD=nursery-test-pass-31"})
@Transactional
class DailyReportIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private jakarta.persistence.EntityManager entityManager;
    @Autowired private TenantOnboardingService onboarding;
    @Autowired private UserRepository users;

    private UUID classId;
    private UUID aarav;
    private UUID diya;

    @BeforeEach
    void setup() throws Exception {
        String body = mockMvc.perform(post("/test/nursery")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode built = json.readTree(body);
        classId = UUID.fromString(built.get("classId").asText());
        aarav = UUID.fromString(built.get("aaravId").asText());
        diya = jdbc.queryForObject("select id from students where class_section_id = ? and first_name = 'Diya'",
                UUID.class, classId);
    }

    private MockHttpServletRequestBuilder sheetPost(LocalDate date) {
        return post("/web/teacher/daily-report/save").param("classId", classId.toString())
                .param("date", date.toString()).with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf());
    }

    private MockHttpServletRequestBuilder withAarav(MockHttpServletRequestBuilder req) {
        String id = aarav.toString();
        return req.param("child", id).param("name." + id, "Aarav Mehta")
                .param("mood." + id, "HAPPY").param("meal.LUNCH." + id, "ALL")
                .param("napFrom." + id, "13:00").param("napTo." + id, "14:15")
                .param("toilet." + id, "3").param("req." + id, "WIPES").param("note." + id, "Loved the sand pit.");
    }

    private JsonNode parentView() throws Exception {
        String body = mockMvc.perform(get("/api/mobile/parent/daily-report").with(user("parent@sprouts.test").roles("PARENT")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    @Test
    void theTeacherSeesTheirNurseryClass() throws Exception {
        String html = mockMvc.perform(get("/web/teacher/daily-report").with(user("teacher@sprouts.test").roles("TEACHER")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(html).contains("data-child=\"Aarav Mehta\"", "data-child=\"Meera Iyer\"", "Nursery A",
                "data-nav=\"DAILY_REPORT\"");
    }

    @Test
    void aDraftStaysWithTheSchoolUntilItIsSent() throws Exception {
        mockMvc.perform(withAarav(sheetPost(LocalDate.now())).param("activities", "Sand play and a story."))
                .andExpect(status().is3xxRedirection());
        JsonNode draft = parentView();
        assertThat(draft.get("available").asBoolean()).isTrue();
        assertThat(draft.get("report").isNull()).isTrue();

        MvcResult sent = mockMvc.perform(withAarav(sheetPost(LocalDate.now())).param("send", "1")
                .param("activities", "Sand play and a story.")).andReturn();
        assertThat(String.valueOf(sent.getFlashMap().get("saved"))).contains("Sent 1 report");

        JsonNode view = parentView();
        JsonNode report = view.get("report");
        assertThat(report.get("mood").asText()).isEqualTo("Happy");
        assertThat(report.get("nap").asText()).isEqualTo("13:00 to 14:15 (1 h 15 min)");
        assertThat(report.get("meals").get(0).get("meal").asText()).isEqualTo("Lunch");
        assertThat(report.get("meals").get(0).get("eaten").asText()).isEqualTo("Ate all");
        assertThat(report.get("requests").get(0).asText()).isEqualTo("Wipes");
        assertThat(report.get("note").asText()).isEqualTo("Loved the sand pit.");
        assertThat(report.get("activities").asText()).isEqualTo("Sand play and a story.");
        assertThat(view.get("days")).hasSize(1);

        entityManager.flush();
        Integer notified = jdbc.queryForObject(
                "select count(*) from notifications n join users u on u.id = n.recipient_id "
                        + "where u.email = 'parent@sprouts.test' and n.type = 'DAILY_REPORT'", Integer.class);
        assertThat(notified).isEqualTo(1);

        // Sending again does not notify again.
        mockMvc.perform(withAarav(sheetPost(LocalDate.now())).param("send", "1"));
        entityManager.flush();
        Integer again = jdbc.queryForObject(
                "select count(*) from notifications n join users u on u.id = n.recipient_id "
                        + "where u.email = 'parent@sprouts.test' and n.type = 'DAILY_REPORT'", Integer.class);
        assertThat(again).isEqualTo(1);
    }

    @Test
    void oneMistakeDoesNotLoseTheClassOrSendAnything() throws Exception {
        String d = diya.toString();
        MvcResult res = mockMvc.perform(withAarav(sheetPost(LocalDate.now()))
                .param("child", d).param("name." + d, "Diya Rao")
                .param("napFrom." + d, "14:00").param("napTo." + d, "13:00")
                .param("send", "1")).andReturn();
        assertThat(String.valueOf(res.getFlashMap().get("error"))).contains("Diya Rao", "before sending");
        // Aarav was saved, but nothing went to parents.
        entityManager.flush();
        Integer saved = jdbc.queryForObject("select count(*) from nursery_daily_report where student_id = ?",
                Integer.class, aarav);
        assertThat(saved).isEqualTo(1);
        assertThat(parentView().get("report").isNull()).isTrue();
    }

    @Test
    void onlyTodayAndTheWeekBeforeCanBeWritten() throws Exception {
        MvcResult future = mockMvc.perform(withAarav(sheetPost(LocalDate.now().plusDays(1)))).andReturn();
        assertThat(String.valueOf(future.getFlashMap().get("error"))).contains("hasn't happened");
        MvcResult old = mockMvc.perform(withAarav(sheetPost(LocalDate.now().minusDays(8)))).andReturn();
        assertThat(String.valueOf(old.getFlashMap().get("error"))).contains("last 7 days");
    }

    @Test
    void aTeacherWhoDoesNotTeachTheClassCannotWriteForIt() throws Exception {
        UUID tenantId = jdbc.queryForObject("select id from tenants where subdomain = 'sproutstest'", UUID.class);
        User other = new User();
        other.setId(UUID.randomUUID());
        other.setTenantId(tenantId);
        other.setAcademicYearId(jdbc.queryForObject(
                "select academic_year_id from users where email = 'teacher@sprouts.test'", UUID.class));
        other.setEmail("other@sprouts.test");
        other.setPasswordHash("irrelevant");
        other.setFullName("Other Teacher");
        other.setRole(UserRole.TEACHER);
        users.saveAndFlush(other);

        mockMvc.perform(post("/web/teacher/daily-report/save").param("classId", classId.toString())
                        .param("date", LocalDate.now().toString()).param("child", aarav.toString())
                        .param("mood." + aarav, "HAPPY")
                        .with(user("other@sprouts.test").roles("TEACHER")).with(csrf()))
                .andExpect(status().isForbidden());
    }

    @Test
    void aSecondarySchoolHasNoDailyReport() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String admin = "dr-sec-" + suffix + "@example.com";
        onboarding.createSchool("Secondary " + suffix, "drsec" + suffix, admin, "AdminPass123!", "Sec Admin",
                SchoolType.SECONDARY);
        String html = mockMvc.perform(get("/web/settings/preferences").with(user(admin).roles("ADMIN")))
                .andReturn().getResponse().getContentAsString();
        assertThat(html).doesNotContain("data-nav=\"DAILY_REPORT\"");
        // Opened by address, the page has nothing to offer: no nursery classes.
        String page = mockMvc.perform(get("/web/teacher/daily-report").with(user(admin).roles("ADMIN")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(page).contains("data-dr-empty");
    }
}
