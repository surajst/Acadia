package com.concept.tenup.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.curriculum.data.Curriculum;
import com.concept.curriculum.data.CurriculumRepository;
import com.concept.curriculum.data.SyllabusType;
import com.concept.oversight.data.StudentProgress;
import com.concept.oversight.data.StudentProgressRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenup.data.TenupResult;
import com.concept.tenup.data.TenupResultRepository;
import com.concept.user.CurrentUserService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.core.Authentication;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** TenUp practice in ACADIA: the launch note's claims and what a result from TenUp changes. */
class TenupPracticeServiceTest {

    static final String LAUNCH = "launch-secret-that-is-at-least-32-bytes-long";
    static final String RESULTS = "results-secret-that-is-at-least-32-bytes-long";
    static final Instant NOW = Instant.parse("2026-12-16T09:00:00Z");

    CurriculumRepository curricula = mock(CurriculumRepository.class);
    StudentRepository students = mock(StudentRepository.class);
    StudentProgressRepository progress = mock(StudentProgressRepository.class);
    StudentMetricRepository metrics = mock(StudentMetricRepository.class);
    TenupResultRepository results = mock(TenupResultRepository.class);
    CurrentUserService currentUser = mock(CurrentUserService.class);
    Authentication auth = mock(Authentication.class);

    UUID tenant = UUID.randomUUID();
    Student student;
    Curriculum topic;
    Curriculum twin; // the same chapter listed a second time
    StudentMetric metric;
    List<StudentProgress> saved = new ArrayList<>();
    TenupPracticeService service;

    @BeforeEach
    void setUp() {
        ClassSection section = mock(ClassSection.class);
        when(section.getId()).thenReturn(UUID.fromString("33333333-3333-4333-8333-333333333333"));
        when(section.getGradeName()).thenReturn("Grade 7");
        when(section.getSectionName()).thenReturn("B");
        student = mock(Student.class);
        when(student.getId()).thenReturn(UUID.fromString("11111111-1111-4111-8111-111111111111"));
        when(student.getTenantId()).thenReturn(tenant);
        when(student.getFirstName()).thenReturn("Asha Rani");
        when(student.getClassSection()).thenReturn(section);
        when(currentUser.getCurrentStudent(auth)).thenReturn(Optional.of(student));
        when(students.findByIdAndTenantId(student.getId(), tenant)).thenReturn(Optional.of(student));

        topic = new Curriculum();
        topic.setId(UUID.randomUUID());
        topic.setStandard(7);
        topic.setSubjectCode("MATH");
        topic.setTopicName("A Peek Beyond the Point");
        topic.setXpReward(50);
        Curriculum other = new Curriculum();
        other.setId(UUID.randomUUID());
        other.setStandard(7);
        other.setSubjectCode("ENGLISH");
        other.setTopicName("Poems");
        twin = new Curriculum();
        twin.setId(UUID.randomUUID());
        twin.setStandard(7);
        twin.setSubjectCode("MATHEMATICS");
        twin.setTopicName("Chapter 3: A Peek Beyond the Point");
        twin.setXpReward(20);
        when(curricula.findByTenantIdAndSyllabusTypeAndStandardOrderByTopicOrderAsc(tenant, SyllabusType.CBSE, 7))
                .thenReturn(List.of(topic, other, twin));
        when(curricula.findByIdAndTenantId(topic.getId(), tenant)).thenReturn(Optional.of(topic));
        when(curricula.findByIdAndTenantId(other.getId(), tenant)).thenReturn(Optional.of(other));

        metric = new StudentMetric();
        metric.setSchoolXp(100);
        when(metrics.findByStudentId(student.getId())).thenReturn(Optional.of(metric));
        when(progress.findByStudentId(student.getId())).thenAnswer(i -> saved);
        when(progress.saveAndFlush(any())).thenAnswer(i -> {
            StudentProgress p = i.getArgument(0);
            if (!saved.contains(p)) saved.add(p);
            return p;
        });

        service = new TenupPracticeService(new TenupSettings(LAUNCH, RESULTS, "https://tenup.example.com/"),
                new TenupChapterCatalog(), currentUser, curricula, students, progress, metrics, results,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void listsOnlyTopicsWithTenUpPracticeWithTheLatestScore() {
        UUID id = student.getId();
        List<TenupResult> rows = List.of(
                new TenupResult(tenant, null, id, "MATHS_7-03", 8, 10, "e2", NOW.atOffset(ZoneOffset.UTC).toLocalDateTime(), null),
                new TenupResult(tenant, null, id, "MATHS_7-03", 3, 10, "e1", NOW.minusSeconds(60).atOffset(ZoneOffset.UTC).toLocalDateTime(), null));
        when(results.findByStudentIdOrderByCompletedAtDesc(id)).thenReturn(rows);
        List<Map<String, Object>> topics = service.practiceTopics(auth);
        assertEquals(2, topics.size()); // the topic and its twin, not English
        assertEquals(topic.getId(), topics.get(0).get("topicId"));
        assertEquals("MATHS_7-03", topics.get(0).get("chapter"));
        assertEquals(8, topics.get(0).get("lastScore"));
        assertEquals(NOW.atOffset(ZoneOffset.UTC).toLocalDateTime(), topics.get(0).get("lastAt"),
                "the latest attempt's time, for the app's Continue learning card");
        assertEquals(topic.getTopicName(), topics.get(0).get("topicName"));
        assertTrue(topics.get(0).get("chapterName") instanceof String name && !name.isBlank(),
                "the chapter's TenUp name");
    }

    @Test
    void theNoteNamesTheStudentClassSectionAndChapterAndLastsTwoMinutes() throws Exception {
        String url = (String) service.launch(auth, topic.getId()).get("url");
        assertTrue(url.startsWith("https://tenup.example.com/partner/acadia/launch?t="), url);
        String note = URLDecoder.decode(url.substring(url.indexOf("t=") + 2), StandardCharsets.UTF_8);
        JsonNode c = new ObjectMapper().readTree(Base64.getUrlDecoder().decode(note.split("\\.")[1]));
        assertEquals("acadia", c.get("iss").asText());
        assertEquals("tenup", c.get("aud").asText());
        assertEquals(120, c.get("exp").asLong() - c.get("iat").asLong());
        assertEquals(student.getId().toString(), c.get("sub").asText());
        assertEquals(tenant.toString(), c.get("school").asText());
        assertEquals(7, c.get("grade").asInt());
        assertEquals("7-B", c.get("section_label").asText());
        assertEquals("Asha", c.get("name").asText()); // first name only
        assertEquals("MATHS_7-03", c.get("chapter").asText());
    }

    @Test
    void refusesTopicsWithoutPracticeAndAnythingWhenSwitchedOff() {
        List<Curriculum> all = curricula.findByTenantIdAndSyllabusTypeAndStandardOrderByTopicOrderAsc(tenant, SyllabusType.CBSE, 7);
        UUID english = all.get(1).getId();
        assertEquals(400, assertThrows(TenupException.class, () -> service.launch(auth, english)).status());
        assertEquals(404, assertThrows(TenupException.class, () -> service.launch(auth, UUID.randomUUID())).status());

        TenupPracticeService off = new TenupPracticeService(new TenupSettings("", "", "https://x"), new TenupChapterCatalog(),
                currentUser, curricula, students, progress, metrics, results, Clock.fixed(NOW, ZoneOffset.UTC));
        assertTrue(off.practiceTopics(auth).isEmpty());
        assertEquals(503, assertThrows(TenupException.class, () -> off.launch(auth, topic.getId())).status());
    }

    private String result(int score, int max, String eventId) {
        return "{\"v\":1,\"event_id\":\"" + eventId + "\",\"type\":\"chapter_check.completed\",\"student\":\"" + student.getId()
                + "\",\"school\":\"" + tenant + "\",\"chapter\":\"MATHS_7-03\",\"chapter_name\":\"A Peek Beyond the Point\",\"score\":"
                + score + ",\"max\":" + max + ",\"completed_at\":\"2026-12-16T08:59:00Z\"}";
    }

    private String sign(String body) {
        return TenupSigning.resultSignature(body, RESULTS, NOW.getEpochSecond());
    }

    @Test
    void aPassingScoreCompletesTheChaptersTopicsAndAwardsTheirXpOnce() {
        String body = result(7, 10, "check-1");
        assertEquals(TenupPracticeService.Received.STORED, service.receiveResult(body, sign(body)));
        assertEquals(2, saved.size()); // the topic and its twin
        assertTrue(saved.stream().allMatch(p -> "APPROVED".equals(p.getStatus()) && p.isCompleted()));
        assertEquals(170, metric.getSchoolXp()); // 100 + 50 + 20

        String again = result(10, 10, "check-2"); // a retake: stored, but no second XP
        service.receiveResult(again, sign(again));
        assertEquals(170, metric.getSchoolXp());
    }

    @Test
    void aLowScoreIsStoredButLeavesTheTopicOpen() {
        String body = result(5, 10, "check-1");
        service.receiveResult(body, sign(body));
        ArgumentCaptor<TenupResult> stored = ArgumentCaptor.forClass(TenupResult.class);
        verify(results).saveAndFlush(stored.capture());
        assertEquals(5, stored.getValue().getScore());
        assertTrue(saved.isEmpty());
        assertEquals(100, metric.getSchoolXp());
    }

    @Test
    void aResultSeenBeforeChangesNothing() {
        when(results.existsByEventId("check-1")).thenReturn(true);
        String body = result(9, 10, "check-1");
        assertEquals(TenupPracticeService.Received.ALREADY_SEEN, service.receiveResult(body, sign(body)));
        verify(results, never()).saveAndFlush(any());
    }

    @Test
    void refusesBadSignaturesAndBadMessages() {
        String body = result(9, 10, "check-1");
        assertEquals(401, assertThrows(TenupException.class, () -> service.receiveResult(body, "t=1,v1=00")).status());
        assertEquals(401, assertThrows(TenupException.class, () -> service.receiveResult(body, null)).status());
        String tooHigh = result(11, 10, "check-1");
        assertEquals(400, assertThrows(TenupException.class, () -> service.receiveResult(tooHigh, sign(tooHigh))).status());
        String notJson = "nope";
        assertEquals(400, assertThrows(TenupException.class, () -> service.receiveResult(notJson, sign(notJson))).status());
        verify(results, never()).saveAndFlush(any());
    }

    @Test
    void anAdminSetsOrClearsATopicsTenUpChapterForItsClassOnly() {
        assertEquals("MATHS_7-05", service.setTopicChapter(tenant, topic.getId(), "MATHS_7-05").get("matched"));
        assertEquals("MATHS_7-05", topic.getTenupChapter());
        assertEquals(400, assertThrows(TenupException.class, () -> service.setTopicChapter(tenant, topic.getId(), "MATHS_8-01")).status());
        assertEquals(400, assertThrows(TenupException.class, () -> service.setTopicChapter(tenant, topic.getId(), "MATHS_7-99")).status());
        assertEquals(404, assertThrows(TenupException.class, () -> service.setTopicChapter(tenant, UUID.randomUUID(), "MATHS_7-05")).status());
        assertEquals("MATHS_7-03", service.setTopicChapter(tenant, topic.getId(), " ").get("matched")); // back to matching by name
        assertNull(topic.getTenupChapter());
    }

    @Test
    void namesSectionsAndFirstNamesWithinTenUpsLimits() {
        assertEquals("7-B", TenupPracticeService.sectionLabel(7, " B "));
        assertEquals("7", TenupPracticeService.sectionLabel(7, null));
        assertEquals("Student", TenupPracticeService.firstName("  "));
        assertEquals("Asha", TenupPracticeService.firstName("Asha Rani"));
    }
}
