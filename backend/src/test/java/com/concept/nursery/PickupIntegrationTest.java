package com.concept.nursery;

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
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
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
class PickupIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private jakarta.persistence.EntityManager entityManager;
    @Autowired private UserRepository users;

    private UUID classId;
    private UUID aarav;
    private String priyaKey;
    private String rameshKey;

    @BeforeEach
    void setup() throws Exception {
        JsonNode built = json.readTree(mockMvc.perform(post("/test/nursery")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        classId = UUID.fromString(built.get("classId").asText());
        aarav = UUID.fromString(built.get("aaravId").asText());
        priyaKey = "PARENT:" + jdbc.queryForObject("select id from parents where email = 'parent@sprouts.test'", UUID.class);
        rameshKey = "CONTACT:" + jdbc.queryForObject("select id from pickup_contacts where student_id = ?", UUID.class, aarav);
    }

    private MvcResult act(String action, String email, String role, String... params) throws Exception {
        var req = post("/web/teacher/pickup/" + action).param("classId", classId.toString())
                .param("studentId", aarav.toString()).with(user(email).roles(role)).with(csrf());
        for (int i = 0; i < params.length; i += 2) {
            req = req.param(params[i], params[i + 1]);
        }
        return mockMvc.perform(req).andExpect(status().is3xxRedirection()).andReturn();
    }

    private MvcResult asTeacher(String action, String... params) throws Exception {
        return act(action, "teacher@sprouts.test", "TEACHER", params);
    }

    private JsonNode parentToday() throws Exception {
        return json.readTree(mockMvc.perform(get("/api/mobile/parent/pickup-today")
                        .with(user("parent@sprouts.test").roles("PARENT")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    private List<String> parentNotifications() {
        entityManager.flush();
        return jdbc.queryForList("select n.title || ' | ' || n.body from notifications n join users u on u.id = n.recipient_id "
                + "where u.email = 'parent@sprouts.test' and n.type = 'PICKUP' order by n.created_at", String.class);
    }

    @Test
    void theBoardListsTheClassAndEachChildsCollectors() throws Exception {
        String html = mockMvc.perform(get("/web/teacher/pickup").with(user("teacher@sprouts.test").roles("TEACHER")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(html).contains("data-child=\"Aarav Mehta\"", "data-status=\"NOT_ARRIVED\"", "4 not arrived",
                "Priya Mehta · Parent", "Ramesh Mehta · Grandfather", "data-nav=\"PICKUP\"")
                // A teacher is never offered someone off the list.
                .doesNotContain("value=\"OTHER\"");
        String office = mockMvc.perform(get("/web/teacher/pickup").with(user("admin@sprouts.test").roles("ADMIN")))
                .andReturn().getResponse().getContentAsString();
        assertThat(office).contains("value=\"OTHER\"");
    }

    @Test
    void arrivingAndGoingHomeTellTheParentsOnce() throws Exception {
        asTeacher("arrive");
        asTeacher("arrive");
        JsonNode in = parentToday();
        assertThat(in.get("status").asText()).isEqualTo("IN_SCHOOL");
        assertThat(in.get("arrivedAt").asText()).matches("\\d{1,2}:\\d{2} [ap]m");

        MvcResult out = asTeacher("collect", "collector", rameshKey);
        assertThat(String.valueOf(out.getFlashMap().get("saved"))).contains("Ramesh Mehta (Grandfather)");
        JsonNode home = parentToday();
        assertThat(home.get("status").asText()).isEqualTo("COLLECTED");
        assertThat(home.get("collectedBy").asText()).isEqualTo("Ramesh Mehta (Grandfather)");
        assertThat(home.get("offList").asBoolean()).isFalse();

        List<String> told = parentNotifications();
        assertThat(told).hasSize(2);
        assertThat(told.get(0)).startsWith("Aarav arrived at school");
        assertThat(told.get(1)).contains("Aarav has gone home", "Collected by Ramesh Mehta (Grandfather)");

        // Collected once is collected.
        MvcResult again = asTeacher("collect", "collector", priyaKey);
        assertThat(String.valueOf(again.getFlashMap().get("error"))).contains("already collected by Ramesh Mehta");
    }

    @Test
    void someoneOffTheListNeedsTheOfficeAndAReason() throws Exception {
        MvcResult teacher = asTeacher("collect", "collector", "OTHER", "otherName", "Suresh", "otherRelation", "Uncle",
                "reason", "Mother phoned");
        assertThat(String.valueOf(teacher.getFlashMap().get("error"))).contains("Only the office");

        MvcResult noReason = act("collect", "admin@sprouts.test", "ADMIN", "collector", "OTHER",
                "otherName", "Suresh", "otherRelation", "Uncle");
        assertThat(String.valueOf(noReason.getFlashMap().get("error"))).contains("why they're collecting");
        assertThat(parentToday().get("status").asText()).isEqualTo("NOT_ARRIVED");

        act("collect", "admin@sprouts.test", "ADMIN", "collector", "OTHER", "otherName", "Suresh Mehta",
                "otherRelation", "Uncle", "reason", "Mother phoned at 2 pm");
        JsonNode home = parentToday();
        assertThat(home.get("status").asText()).isEqualTo("COLLECTED");
        assertThat(home.get("offList").asBoolean()).isTrue();
        assertThat(parentNotifications()).last().asString()
                .contains("Suresh Mehta (Uncle)", "not on your pick-up list", "Mother phoned at 2 pm");
        Integer audited = jdbc.queryForObject("select count(*) from audit_logs where action = 'PICKUP_OFF_LIST'",
                Integer.class);
        assertThat(audited).isGreaterThanOrEqualTo(1);
    }

    @Test
    void aCollectorFromAnotherChildsListIsRefused() throws Exception {
        UUID diya = jdbc.queryForObject("select id from students where class_section_id = ? and first_name = 'Diya'",
                UUID.class, classId);
        MvcResult res = mockMvc.perform(post("/web/teacher/pickup/collect").param("classId", classId.toString())
                        .param("studentId", diya.toString()).param("collector", rameshKey)
                        .with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf()))
                .andReturn();
        assertThat(String.valueOf(res.getFlashMap().get("error"))).contains("isn't on Diya's pick-up list");
    }

    @Test
    void aMistakeCanBeUndoneForAShortWhile() throws Exception {
        asTeacher("arrive");
        asTeacher("collect", "collector", priyaKey);
        asTeacher("undo");
        assertThat(parentToday().get("status").asText()).isEqualTo("IN_SCHOOL");
        assertThat(parentNotifications()).last().asString().contains("Correction for Aarav", "the pick-up was marked by mistake");

        // Twenty minutes on, the arrival stands.
        jdbc.update("update nursery_pickup set arrived_at = arrived_at - interval '20' minute where student_id = ?", aarav);
        entityManager.clear();
        MvcResult late = asTeacher("undo");
        assertThat(String.valueOf(late.getFlashMap().get("error"))).contains("too late");
    }

    @Test
    void aTeacherOfAnotherClassCannotMarkTheChild() throws Exception {
        UUID tenantId = jdbc.queryForObject("select id from tenants where subdomain = 'sproutstest'", UUID.class);
        User other = new User();
        other.setId(UUID.randomUUID());
        other.setTenantId(tenantId);
        other.setAcademicYearId(jdbc.queryForObject(
                "select academic_year_id from users where email = 'teacher@sprouts.test'", UUID.class));
        other.setEmail("other-pu@sprouts.test");
        other.setPasswordHash("irrelevant");
        other.setFullName("Other Teacher");
        other.setRole(UserRole.TEACHER);
        users.saveAndFlush(other);
        mockMvc.perform(post("/web/teacher/pickup/arrive").param("classId", classId.toString())
                        .param("studentId", aarav.toString())
                        .with(user("other-pu@sprouts.test").roles("TEACHER")).with(csrf()))
                .andExpect(status().isForbidden());
    }
}
