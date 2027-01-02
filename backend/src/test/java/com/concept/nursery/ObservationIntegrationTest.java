package com.concept.nursery;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {"app.dev-mode=true", "DEMO_ADMIN_PASSWORD=nursery-test-pass-31"})
@Transactional
class ObservationIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private jakarta.persistence.EntityManager entityManager;

    private UUID classId;
    private UUID aarav;
    private UUID diya;

    @BeforeEach
    void setup() throws Exception {
        JsonNode built = json.readTree(mockMvc.perform(post("/test/nursery")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        classId = UUID.fromString(built.get("classId").asText());
        aarav = UUID.fromString(built.get("aaravId").asText());
        diya = jdbc.queryForObject("select id from students where class_section_id = ? and first_name = 'Diya'",
                UUID.class, classId);
    }

    private static byte[] png() throws Exception {
        BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    private MvcResult observe(UUID child, String area, String note, byte[] photo, boolean shared, LocalDate on)
            throws Exception {
        MockMultipartHttpServletRequestBuilder req = multipart("/web/teacher/observations/add");
        if (photo != null) {
            req.file(new MockMultipartFile("photo", "p.png", "image/png", photo));
        }
        req.param("classId", classId.toString()).param("studentId", child.toString()).param("area", area)
                .param("observedOn", on.toString()).param("note", note);
        if (shared) {
            req.param("shared", "1");
        }
        return mockMvc.perform(req.with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf()))
                .andExpect(status().is3xxRedirection()).andReturn();
    }

    private JsonNode journey() throws Exception {
        return json.readTree(mockMvc.perform(get("/api/mobile/parent/journey").with(user("parent@sprouts.test").roles("PARENT")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }

    @Test
    void theJournalShowsEachChildsCoverageAcrossTheAreas() throws Exception {
        observe(aarav, "PHYSICAL", "Climbed the frame on his own.", null, true, LocalDate.now());
        String html = mockMvc.perform(get("/web/teacher/observations").param("studentId", aarav.toString())
                        .with(user("teacher@sprouts.test").roles("TEACHER")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(html).contains("data-coverage=\"Aarav Mehta\"", "Socio-emotional", "Learning habits",
                "Climbed the frame on his own.", "data-nav=\"OBSERVATIONS\"", "New observation for Aarav Mehta");
    }

    @Test
    void sharedObservationsReachTheParentsWithTheirPhoto() throws Exception {
        MvcResult res = observe(aarav, "COGNITIVE", "Counted eight blocks aloud.", png(), true, LocalDate.now());
        assertThat(res.getFlashMap().get("error")).isNull();
        observe(aarav, "SOCIO_EMOTIONAL", "Found sharing hard today.", null, false, LocalDate.now());

        JsonNode j = journey();
        assertThat(j.get("available").asBoolean()).isTrue();
        assertThat(j.get("observations")).hasSize(1);
        JsonNode o = j.get("observations").get(0);
        assertThat(o.get("area").asText()).isEqualTo("Cognitive development");
        assertThat(o.get("note").asText()).isEqualTo("Counted eight blocks aloud.");
        assertThat(o.get("thumbUrl").isNull()).isFalse();
    }

    @Test
    void aPhotoNeedsConsentAndANoteNeedsAnAreaAndAPastDate() throws Exception {
        assertThat(String.valueOf(observe(diya, "PHYSICAL", "Ran a lap.", png(), true, LocalDate.now())
                .getFlashMap().get("error"))).contains("no photo consent on file for Diya");
        assertThat(String.valueOf(observe(aarav, "", "Ran a lap.", null, true, LocalDate.now())
                .getFlashMap().get("error"))).contains("Choose a development area");
        assertThat(String.valueOf(observe(aarav, "PHYSICAL", "Ran a lap.", null, true, LocalDate.now().plusDays(1))
                .getFlashMap().get("error"))).contains("future");
        entityManager.flush();
        Integer saved = jdbc.queryForObject("select count(*) from nursery_observation", Integer.class);
        assertThat(saved).isZero();
    }

    @Test
    void aTermReportIsBuiltAndPublishedOnlyWhenEveryAreaIsDone() throws Exception {
        observe(aarav, "LANGUAGE", "Told the class about his trip.", null, true, LocalDate.now().minusDays(3));
        observe(aarav, "LANGUAGE", "Teacher's working note.", null, false, LocalDate.now().minusDays(2));
        MvcResult created = mockMvc.perform(post("/web/teacher/observations/report/create")
                        .param("classId", classId.toString()).param("studentId", aarav.toString())
                        .param("title", "Term 1").param("from", LocalDate.now().minusDays(30).toString())
                        .param("to", LocalDate.now().toString())
                        .with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf()))
                .andExpect(status().is3xxRedirection()).andReturn();
        String url = created.getResponse().getRedirectedUrl();
        UUID reportId = UUID.fromString(url.substring(url.lastIndexOf('/') + 1));

        String sheet = mockMvc.perform(get(url).with(user("teacher@sprouts.test").roles("TEACHER")))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(sheet).contains("Told the class about his trip.", "working note.", "Noted this term (2)");

        var save = post(url + "/save").param("level.LANGUAGE", "CONFIDENT").param("comment.LANGUAGE", "A keen talker.")
                .param("publish", "1").with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf());
        MvcResult partial = mockMvc.perform(save).andReturn();
        assertThat(String.valueOf(partial.getFlashMap().get("error"))).contains("every area", "Physical development");
        assertThat(journey().get("reports")).isEmpty();
        mockMvc.perform(get("/api/mobile/parent/progress-report/" + reportId).with(user("parent@sprouts.test").roles("PARENT")))
                .andExpect(status().isForbidden());

        var full = post(url + "/save").param("overall", "A happy, curious term.").param("publish", "1");
        for (String area : new String[]{"PHYSICAL", "SOCIO_EMOTIONAL", "COGNITIVE", "LANGUAGE", "AESTHETIC", "LEARNING_HABITS"}) {
            full = full.param("level." + area, "DEVELOPING");
        }
        full = full.param("comment.LANGUAGE", "A keen talker.");
        MvcResult published = mockMvc.perform(full.with(user("teacher@sprouts.test").roles("TEACHER")).with(csrf())).andReturn();
        assertThat(String.valueOf(published.getFlashMap().get("saved"))).contains("Published");

        JsonNode j = journey();
        assertThat(j.get("reports")).hasSize(1);
        JsonNode report = json.readTree(mockMvc.perform(get("/api/mobile/parent/progress-report/" + reportId)
                .with(user("parent@sprouts.test").roles("PARENT"))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        assertThat(report.get("overallComment").asText()).isEqualTo("A happy, curious term.");
        JsonNode language = report.get("areas").get(3);
        assertThat(language.get("label").asText()).isEqualTo("Language and literacy development");
        assertThat(language.get("progressLabel").asText()).isEqualTo("Developing well");
        assertThat(language.get("comment").asText()).isEqualTo("A keen talker.");
        // The parent sees the shared observation, never the working note.
        assertThat(language.get("evidence")).hasSize(1);
        assertThat(language.get("evidence").get(0).get("note").asText()).isEqualTo("Told the class about his trip.");

        entityManager.flush();
        Integer notified = jdbc.queryForObject("select count(*) from notifications n join users u on u.id = n.recipient_id "
                + "where u.email = 'parent@sprouts.test' and n.type = 'PROGRESS_REPORT'", Integer.class);
        assertThat(notified).isEqualTo(1);
    }

    @Test
    void onlyTheAuthorOrAnAdminDeletesAnObservation() throws Exception {
        observe(aarav, "AESTHETIC", "Painted a sunflower.", null, true, LocalDate.now());
        entityManager.flush();
        UUID id = jdbc.queryForObject("select id from nursery_observation", UUID.class);
        mockMvc.perform(post("/web/teacher/observations/" + id + "/delete").param("classId", classId.toString())
                        .param("studentId", aarav.toString()).with(user("admin@sprouts.test").roles("ADMIN")).with(csrf()))
                .andExpect(status().is3xxRedirection());
        entityManager.flush();
        Integer left = jdbc.queryForObject("select count(*) from nursery_observation", Integer.class);
        assertThat(left).isZero();
    }
}
