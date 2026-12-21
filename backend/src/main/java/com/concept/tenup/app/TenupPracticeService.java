package com.concept.tenup.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.common.GradeLevel;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * TenUp practice inside ACADIA (docs/integrations/acadia-tenup.md): which syllabus topics have
 * TenUp practice, the signed note that opens TenUp, and the results TenUp sends back.
 */
@Service
public class TenupPracticeService {

    private static final Logger log = LoggerFactory.getLogger(TenupPracticeService.class);
    private static final ObjectMapper JSON = new ObjectMapper();

    /** A TenUp chapter check at or above this percentage completes the topic and awards its XP. */
    public static final int PASS_PERCENT = 60;
    /** How long a launch note is good for. */
    static final long NOTE_SECONDS = 120;

    private final TenupSettings settings;
    private final TenupChapterCatalog catalog;
    private final CurrentUserService currentUserService;
    private final CurriculumRepository curriculumRepository;
    private final StudentRepository studentRepository;
    private final StudentProgressRepository progressRepository;
    private final StudentMetricRepository metricRepository;
    private final TenupResultRepository resultRepository;
    private final Clock clock;

    @Autowired
    public TenupPracticeService(TenupSettings settings, TenupChapterCatalog catalog, CurrentUserService currentUserService,
                                CurriculumRepository curriculumRepository, StudentRepository studentRepository,
                                StudentProgressRepository progressRepository, StudentMetricRepository metricRepository,
                                TenupResultRepository resultRepository) {
        this(settings, catalog, currentUserService, curriculumRepository, studentRepository, progressRepository,
                metricRepository, resultRepository, Clock.systemUTC());
    }

    TenupPracticeService(TenupSettings settings, TenupChapterCatalog catalog, CurrentUserService currentUserService,
                         CurriculumRepository curriculumRepository, StudentRepository studentRepository,
                         StudentProgressRepository progressRepository, StudentMetricRepository metricRepository,
                         TenupResultRepository resultRepository, Clock clock) {
        this.settings = settings;
        this.catalog = catalog;
        this.currentUserService = currentUserService;
        this.curriculumRepository = curriculumRepository;
        this.studentRepository = studentRepository;
        this.progressRepository = progressRepository;
        this.metricRepository = metricRepository;
        this.resultRepository = resultRepository;
        this.clock = clock;
    }

    // ─── Syllabus: which topics have TenUp practice ─────────────────────────

    /**
     * The signed-in student's topics that have TenUp practice, with their latest TenUp score.
     * Empty when the integration is off or the student has no class.
     */
    public List<Map<String, Object>> practiceTopics(Authentication authentication) {
        if (!settings.enabled()) return List.of();
        Student student = requireStudent(authentication);
        int standard = standardOf(student);
        if (standard == GradeLevel.UNKNOWN) return List.of();

        Map<String, TenupResult> latest = new HashMap<>();
        for (TenupResult r : resultRepository.findByStudentIdOrderByCompletedAtDesc(student.getId())) {
            latest.putIfAbsent(r.getChapterCode(), r);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Curriculum topic : curriculumRepository.findByTenantIdAndSyllabusTypeAndStandardOrderByTopicOrderAsc(
                student.getTenantId(), SyllabusType.CBSE, standard)) {
            Optional<TenupChapterCatalog.Chapter> chapter = chapterOf(topic);
            if (chapter.isEmpty()) continue;
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("topicId", topic.getId());
            row.put("chapter", chapter.get().code());
            // Name and topic for the app's Learn tab, which lists chapters
            // and offers to continue the one practised last.
            row.put("chapterName", chapter.get().name());
            row.put("topicName", topic.getTopicName());
            TenupResult r = latest.get(chapter.get().code());
            row.put("lastScore", r == null ? null : r.getScore());
            row.put("lastMax", r == null ? null : r.getMaxScore());
            row.put("lastAt", r == null ? null : r.getCompletedAt());
            out.add(row);
        }
        return out;
    }

    // ─── School admin: which TenUp chapter a topic is ────────────────────────

    /**
     * Sets (or, with null or blank, clears) the TenUp chapter of one of the school's topics. Clearing
     * goes back to matching by name. The chapter must be TenUp's for the topic's class.
     */
    @Transactional
    public Map<String, Object> setTopicChapter(UUID tenantId, UUID topicId, String chapterCode) {
        if (tenantId == null) throw TenupException.badRequest("No school selected");
        Curriculum topic = curriculumRepository.findByIdAndTenantId(topicId, tenantId)
                .orElseThrow(() -> TenupException.notFound("Topic not found"));
        String code = chapterCode == null || chapterCode.isBlank() ? null : chapterCode.trim();
        if (code != null) {
            TenupChapterCatalog.Chapter chapter = catalog.byCode(code)
                    .orElseThrow(() -> TenupException.badRequest("TenUp has no chapter " + code));
            if (topic.getStandard() == null || chapter.grade() != topic.getStandard()) {
                throw TenupException.badRequest(code + " is a Class " + chapter.grade() + " chapter");
            }
        }
        topic.setTenupChapter(code);
        curriculumRepository.save(topic);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("topicId", topic.getId());
        out.put("tenupChapter", code);
        out.put("matched", chapterOf(topic).map(TenupChapterCatalog.Chapter::code).orElse(null));
        return out;
    }

    // ─── Launch: the signed note that opens TenUp ───────────────────────────

    /** The TenUp address, with a fresh signed note, that opens this topic's chapter for the student. */
    public Map<String, Object> launch(Authentication authentication, UUID topicId) {
        if (!settings.enabled()) throw TenupException.unavailable("TenUp practice is not switched on");
        Student student = requireStudent(authentication);
        ClassSection section = student.getClassSection();
        int standard = standardOf(student);
        if (section == null || standard < 6 || standard > 10) throw TenupException.badRequest("TenUp practice is for Classes 6 to 10");
        Curriculum topic = curriculumRepository.findByIdAndTenantId(topicId, student.getTenantId())
                .orElseThrow(() -> TenupException.notFound("Topic not found"));
        if (topic.getStandard() == null || topic.getStandard() != standard) throw TenupException.notFound("Topic not found");
        TenupChapterCatalog.Chapter chapter = chapterOf(topic)
                .orElseThrow(() -> TenupException.badRequest("This topic has no TenUp practice"));

        long now = clock.instant().getEpochSecond();
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("iss", "acadia");
        claims.put("aud", "tenup");
        claims.put("iat", now);
        claims.put("exp", now + NOTE_SECONDS);
        claims.put("jti", UUID.randomUUID().toString());
        claims.put("sub", student.getId().toString());
        claims.put("school", student.getTenantId().toString());
        claims.put("grade", standard);
        claims.put("section", section.getId().toString());
        claims.put("section_label", sectionLabel(standard, section.getSectionName()));
        claims.put("name", firstName(student.getFirstName()));
        claims.put("chapter", chapter.code());
        String note = TenupSigning.signNote(claims, settings.launchSecret());
        return Map.of("url", settings.baseUrl() + "/partner/acadia/launch?t=" + URLEncoder.encode(note, StandardCharsets.UTF_8));
    }

    static String sectionLabel(int standard, String sectionName) {
        String s = sectionName == null ? "" : sectionName.trim();
        String label = s.isEmpty() ? String.valueOf(standard) : standard + "-" + s;
        return label.length() > 20 ? label.substring(0, 20) : label;
    }

    static String firstName(String raw) {
        String name = raw == null ? "" : raw.trim().split("\\s+")[0];
        if (name.isEmpty()) return "Student";
        return name.length() > 40 ? name.substring(0, 40) : name;
    }

    // ─── Results: what TenUp sends back ─────────────────────────────────────

    public enum Received { STORED, ALREADY_SEEN }

    /**
     * A chapter-check result from TenUp. Signature first, then the body; a passing score completes the
     * topic and awards its XP once.
     */
    @Transactional
    public Received receiveResult(String rawBody, String signature) {
        if (!settings.enabled()) throw TenupException.unavailable("TenUp practice is not switched on");
        if (!TenupSigning.resultSignatureValid(signature, rawBody, settings.resultsSecret(), clock.instant().getEpochSecond())) {
            throw TenupException.unauthorized("Bad signature");
        }
        JsonNode body;
        try {
            body = JSON.readTree(rawBody);
        } catch (Exception e) {
            throw TenupException.badRequest("Not JSON");
        }
        if (body == null || body.path("v").asInt() != 1 || !"chapter_check.completed".equals(body.path("type").asText())) {
            throw TenupException.badRequest("Unknown message");
        }
        String eventId = body.path("event_id").asText("");
        String chapterCode = body.path("chapter").asText("");
        int score = body.path("score").asInt(-1);
        int max = body.path("max").asInt(-1);
        UUID studentId = uuid(body.path("student").asText(""));
        UUID tenantId = uuid(body.path("school").asText(""));
        LocalDateTime completedAt = time(body.path("completed_at").asText(""));
        if (eventId.isEmpty() || eventId.length() > 64 || !TenupChapterCatalog.validCode(chapterCode)
                || max <= 0 || score < 0 || score > max || studentId == null || tenantId == null || completedAt == null) {
            throw TenupException.badRequest("Bad message");
        }
        if (resultRepository.existsByEventId(eventId)) return Received.ALREADY_SEEN;

        Student student = studentRepository.findByIdAndTenantId(studentId, tenantId)
                .orElseThrow(() -> TenupException.notFound("Student not found"));
        try {
            resultRepository.saveAndFlush(new TenupResult(tenantId, student.getAcademicYearId(), studentId, chapterCode, score, max, eventId,
                    completedAt, LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)));
        } catch (DataIntegrityViolationException e) {
            return Received.ALREADY_SEEN; // the same result arrived twice at once
        }

        if (score * 100 >= max * PASS_PERCENT) {
            // Every topic that is this chapter: a school may list a chapter twice.
            for (Curriculum topic : topicsFor(student, chapterCode)) completeTopic(student, topic);
        }
        log.info("TenUp result stored: student {} chapter {} {}/{}", studentId, chapterCode, score, max);
        return Received.STORED;
    }

    private List<Curriculum> topicsFor(Student student, String chapterCode) {
        int standard = standardOf(student);
        return curriculumRepository.findByTenantIdAndSyllabusTypeAndStandardOrderByTopicOrderAsc(
                        student.getTenantId(), SyllabusType.CBSE, standard).stream()
                .filter(t -> chapterOf(t).map(c -> c.code().equals(chapterCode)).orElse(false))
                .toList();
    }

    /** Completes and approves the topic and adds its XP, unless it is approved already. */
    private void completeTopic(Student student, Curriculum topic) {
        StudentProgress progress = progressRepository.findByStudentId(student.getId()).stream()
                .filter(p -> p.getCurriculum().getId().equals(topic.getId()))
                .findFirst()
                .orElseGet(() -> {
                    StudentProgress p = new StudentProgress();
                    p.setStudent(student);
                    p.setCurriculum(topic);
                    return p;
                });
        if ("APPROVED".equals(progress.getStatus())) return;
        progress.setStatus("APPROVED");
        progress.setCompleted(true);
        progress.setCompletedAt(LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
        progress.setRejectionReason(null);
        progressRepository.saveAndFlush(progress);

        StudentMetric metric = metricRepository.findByStudentId(student.getId()).orElseGet(() -> {
            StudentMetric m = new StudentMetric();
            m.setId(UUID.randomUUID());
            m.setStudent(student);
            m.setTenantId(student.getTenantId());
            m.setAcademicYearId(student.getAcademicYearId());
            m.setSchoolXp(0);
            m.setParentXp(0);
            m.setActiveStreak(0);
            return m;
        });
        int xp = topic.getXpReward() != null ? topic.getXpReward() : 0;
        metric.earnSchoolXp(xp);
        metricRepository.saveAndFlush(metric);
    }

    // ─── helpers ────────────────────────────────────────────────────────────

    private Optional<TenupChapterCatalog.Chapter> chapterOf(Curriculum topic) {
        return catalog.match(topic.getSubjectCode(), topic.getStandard(), topic.getTopicName(), topic.getTenupChapter());
    }

    private Student requireStudent(Authentication authentication) {
        return currentUserService.getCurrentStudent(authentication)
                .orElseThrow(() -> TenupException.badRequest("Student record not found"));
    }

    private static int standardOf(Student student) {
        return student.getClassSection() == null ? GradeLevel.UNKNOWN : GradeLevel.parse(student.getClassSection().getGradeName());
    }

    private static UUID uuid(String s) {
        try {
            return UUID.fromString(s);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static LocalDateTime time(String s) {
        try {
            return LocalDateTime.ofInstant(Instant.parse(s), ZoneOffset.UTC);
        } catch (Exception e) {
            return null;
        }
    }
}
