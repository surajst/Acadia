package com.concept.tenup;

import com.concept.tenup.app.TenupSigning;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The TenUp endpoints in the running app (with V33 applied and Hibernate validating it): the results
 * endpoint is reachable without signing in but trusts only TenUp's signature; the student endpoints
 * are for students only.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "app.dev-mode=true",
        "ACADIA_TENUP_LAUNCH_SECRET=launch-secret-that-is-at-least-32-bytes-long",
        "ACADIA_TENUP_RESULTS_SECRET=results-secret-that-is-at-least-32-bytes-long",
})
@Transactional
class TenupEndpointsTest {

    @Autowired private MockMvc mockMvc;

    private static final String RESULTS = "results-secret-that-is-at-least-32-bytes-long";

    private String body(UUID student) {
        return "{\"v\":1,\"event_id\":\"" + UUID.randomUUID() + "\",\"type\":\"chapter_check.completed\",\"student\":\"" + student
                + "\",\"school\":\"" + UUID.randomUUID() + "\",\"chapter\":\"MATHS_7-03\",\"chapter_name\":\"x\",\"score\":7,\"max\":10,"
                + "\"completed_at\":\"2026-12-16T08:59:00Z\"}";
    }

    @Test
    void resultsNeedTenUpsSignatureNotASignIn() throws Exception {
        String b = body(UUID.randomUUID());
        mockMvc.perform(post("/api/integrations/tenup/results").contentType(MediaType.APPLICATION_JSON).content(b))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.ok").value(false));
        mockMvc.perform(post("/api/integrations/tenup/results").contentType(MediaType.APPLICATION_JSON).content(b)
                        .header("X-TenUp-Signature", TenupSigning.resultSignature(b, "a-different-secret-of-32-bytes-or-more", Instant.now().getEpochSecond())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void aSignedResultForAStudentAcadiaDoesNotHaveIsNotFound() throws Exception {
        String b = body(UUID.randomUUID());
        mockMvc.perform(post("/api/integrations/tenup/results").contentType(MediaType.APPLICATION_JSON).content(b)
                        .header("X-TenUp-Signature", TenupSigning.resultSignature(b, RESULTS, Instant.now().getEpochSecond())))
                .andExpect(status().isNotFound());
    }

    @Test
    void onlyStudentsReachTheStudentEndpoints() throws Exception {
        for (String role : new String[] {"PARENT", "TEACHER"}) {
            int topics = mockMvc.perform(get("/api/mobile/student/tenup/topics").with(user("x@example.com").roles(role)))
                    .andReturn().getResponse().getStatus();
            int launch = mockMvc.perform(post("/api/mobile/student/tenup/launch").with(user("x@example.com").roles(role))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"topicId\":\"" + UUID.randomUUID() + "\"}"))
                    .andReturn().getResponse().getStatus();
            assertTrue(topics == 401 || topics == 403, role + " topics: " + topics);
            assertTrue(launch == 401 || launch == 403, role + " launch: " + launch);
        }
        mockMvc.perform(get("/api/mobile/student/tenup/topics")).andExpect(status().is4xxClientError());
        int admin = mockMvc.perform(put("/api/admin/tenup/topics/" + UUID.randomUUID()).with(user("x@example.com").roles("TEACHER"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"tenupChapter\":\"MATHS_7-03\"}"))
                .andReturn().getResponse().getStatus();
        assertTrue(admin == 401 || admin == 403, "a teacher must not set TenUp chapters: " + admin);
    }
}
