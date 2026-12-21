package com.concept.parent.app;

import com.concept.academics.app.ScholarLevel;
import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.announcement.Announcement;
import com.concept.announcement.AnnouncementRepository;
import com.concept.language.SpeechService;
import com.concept.language.SupportedLanguages;
import com.concept.language.TranslationService;
import com.concept.shared.data.AcademicSubmission;
import com.concept.shared.data.AcademicSubmissionRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.Parent;
import com.concept.parent.data.ParentQuest;
import com.concept.parent.data.ParentQuestRepository;
import com.concept.parent.data.ParentReward;
import com.concept.parent.data.ParentRewardRepository;
import com.concept.shared.data.ParentRepository;
import com.concept.shared.data.Student;
import com.concept.oversight.app.StudentProgressService;
import com.concept.shared.data.StudentRepository;
import com.concept.parentapp.AttendanceRecord;
import com.concept.parentapp.DateRange;
import com.concept.parentapp.SisDataProvider;
import com.concept.parentapp.StudentSummary;
import com.concept.transport.BusRoute;
import com.concept.transport.BusRouteRepository;
import java.math.BigDecimal;
import com.concept.fees.app.StudentFeeSummary;
import com.concept.fees.app.FeeManagementService;
import com.concept.fees.data.FeeInvoice;
import com.concept.fees.data.FeeInvoiceRepository;
import com.concept.recognition.app.RecognitionService;
import com.concept.fees.app.StudentFeeSummaryService;
import com.concept.user.CurrentUserService;
import com.concept.tenant.TenantRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Base64;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Application layer for the parent-facing surface (mobile app + web portal).
 * Owns every decision — parent resolution, child-ownership checks, XP math,
 * translation/TTS, and persistence — so the web controllers only bind requests
 * and shape responses (ADR 0001).
 *
 * <p>Every child a request touches is resolved through the caller's own linked
 * children, so a parent can never read or mutate another family's data by
 * passing a different id — the recurring cross-tenant/cross-family IDOR class
 * is handled here, once.
 */
@Service
public class ParentService {

    /**
     * Field-injected so the long constructor every caller relies on stays as it
     * is; only consulted to tell a family account from a school.
     */
    @org.springframework.beans.factory.annotation.Autowired
    private TenantRepository tenantRepository;

    private boolean isFamily(UUID tenantId) {
        return tenantId != null && tenantRepository != null
                && tenantRepository.findById(tenantId).map(t -> t.isFamily()).orElse(false);
    }

    private final StudentRepository studentRepository;
    private final StudentMetricRepository studentMetricRepository;
    private final AcademicSubmissionRepository academicSubmissionRepository;
    private final ParentRewardRepository parentRewardRepository;
    private final ParentQuestRepository parentQuestRepository;
    private final ParentRepository parentRepository;
    private final AnnouncementRepository announcementRepository;
    private final BusRouteRepository busRouteRepository;
    private final StudentProgressService studentProgressService;
    private final SisDataProvider sisDataProvider;
    private final TranslationService translationService;
    private final SpeechService speechService;
    private final StudentFeeSummaryService studentFeeSummaryService;
    private final RecognitionService recognitionService;
    private final FeeManagementService feeManagementService;
    private final FeeInvoiceRepository feeInvoiceRepository;
    private final CurrentUserService currentUserService;

    public ParentService(StudentRepository studentRepository,
                         StudentMetricRepository studentMetricRepository,
                         AcademicSubmissionRepository academicSubmissionRepository,
                         ParentRewardRepository parentRewardRepository,
                         ParentQuestRepository parentQuestRepository,
                         ParentRepository parentRepository,
                         AnnouncementRepository announcementRepository,
                         BusRouteRepository busRouteRepository,
                         StudentProgressService studentProgressService,
                         SisDataProvider sisDataProvider,
                         TranslationService translationService,
                         SpeechService speechService,
                         StudentFeeSummaryService studentFeeSummaryService,
                         RecognitionService recognitionService,
                         FeeManagementService feeManagementService,
                         FeeInvoiceRepository feeInvoiceRepository,
                         CurrentUserService currentUserService) {
        this.studentRepository = studentRepository;
        this.studentMetricRepository = studentMetricRepository;
        this.academicSubmissionRepository = academicSubmissionRepository;
        this.parentRewardRepository = parentRewardRepository;
        this.parentQuestRepository = parentQuestRepository;
        this.parentRepository = parentRepository;
        this.announcementRepository = announcementRepository;
        this.busRouteRepository = busRouteRepository;
        this.studentProgressService = studentProgressService;
        this.sisDataProvider = sisDataProvider;
        this.translationService = translationService;
        this.speechService = speechService;
        this.studentFeeSummaryService = studentFeeSummaryService;
        this.recognitionService = recognitionService;
        this.feeManagementService = feeManagementService;
        this.feeInvoiceRepository = feeInvoiceRepository;
        this.currentUserService = currentUserService;
    }

    // ─── Resolve helpers ────────────────────────────────────────────────────

    private Parent requireParent(Authentication authentication) {
        return currentUserService.getCurrentParent(authentication)
                .orElseThrow(() -> ParentException.badRequest("No parent record found"));
    }

    /**
     * Resolves the student a parent-scoped request should act on. A supplied
     * studentId must belong to one of this parent's own linked children —
     * otherwise falls back to the first linked child. Prevents reading another
     * family's data by passing a different studentId.
     */
    private UUID resolveStudentId(UUID studentId, Authentication authentication) {
        List<Student> children = currentUserService.getCurrentParent(authentication)
                .map(studentRepository::findByParentsContaining)
                .orElse(List.of());
        if (children.isEmpty()) return null;
        if (studentId != null && children.stream().anyMatch(s -> s.getId().equals(studentId))) {
            return studentId;
        }
        return children.get(0).getId();
    }

    private Student resolveChildForParent(Parent parent) {
        if (parent == null) return null;
        List<Student> linked = studentRepository.findByParentsContaining(parent);
        return linked.isEmpty() ? null : linked.get(0);
    }

    // ─── Mobile dashboard ───────────────────────────────────────────────────

    public Map<String, Object> mobileDashboard(UUID requestedStudentId, Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) {
            throw ParentException.badRequest("No student found for this parent.");
        }

        List<Student> children = studentRepository.findByParentsContaining(parent);
        boolean family = isFamily(parent.getTenantId());
        if (children.isEmpty() && family) {
            // A family parent who has just signed up has no children yet. That
            // is the start of the account, not a fault: the app shows "add your
            // first child" from this.
            Map<String, Object> empty = new HashMap<>();
            Map<String, Object> parentInfo = new HashMap<>();
            parentInfo.put("id", parent.getId());
            parentInfo.put("firstName", parent.getFirstName());
            parentInfo.put("lastName", parent.getLastName());
            parentInfo.put("preferredLanguage", parent.getPreferredLanguage());
            empty.put("parent", parentInfo);
            empty.put("student", Map.of());
            empty.put("children", List.of());
            empty.put("parentQuests", List.of());
            empty.put("parentRewards", List.of());
            empty.put("pendingRewards", List.of());
            empty.put("family", true);
            return empty;
        }
        if (children.isEmpty()) {
            throw ParentException.badRequest("No student found for this parent.");
        }

        Student student = children.stream()
                .filter(s -> requestedStudentId != null && s.getId().equals(requestedStudentId))
                .findFirst()
                .orElse(children.get(0));

        UUID studentId = student.getId();

        StudentMetric studentMetrics = studentMetricRepository.findByStudentId(studentId).orElse(new StudentMetric());

        // Earned, not left to spend: buying in the store must not lower a level.
        int totalXp = studentMetrics.getSchoolXpEarned() != null ? studentMetrics.getSchoolXpEarned() : 0;
        // A family has no school XP: everything a child earns comes from the
        // parent's quests, so the level has to count that or it never moves.
        if (family) {
            // XP earned, not XP left: spending in the store must not lower a level.
            totalXp = parentQuestRepository.findByStudentIdAndStatus(studentId, "APPROVED").stream()
                    .mapToInt(q -> q.getXpBounty() == null ? 0 : q.getXpBounty()).sum();
        }
        ScholarLevel lvl = ScholarLevel.of(totalXp);
        int scholarLevel = lvl.level();
        int levelProgress = lvl.progressPercent();
        int xpToNextLevel = lvl.xpToNext();

        List<AcademicSubmission> submissions = academicSubmissionRepository.findByStudentId(studentId);
        List<ParentReward> pendingRewards = parentRewardRepository.findByStudentIdAndStatus(studentId, "PENDING");
        List<ParentQuest> parentQuests = parentQuestRepository.findByStudentId(studentId);
        List<ParentReward> parentRewards = parentRewardRepository.findByStudentId(studentId);

        // Today only, in the school's own timezone.
        //
        // This asked for every record since the year 2000 and then reported
        // get(0) as today's status -- so a child marked absent yesterday was
        // still "absent today" on the parent's home screen this morning, on a
        // day nobody had taken the register. Whatever that first row happened
        // to be became the answer.
        //
        // LocalDate.now() is the school's date because SchoolTimeZoneConfig
        // pins the JVM zone; under UTC this would flip a day early each
        // evening, which is the boundary case the same bug hides behind.
        LocalDate today = LocalDate.now();
        List<AttendanceRecord> todaysAttendance =
                sisDataProvider.getAttendance(studentId, new DateRange(today, today));
        String attendanceStatus = todaysAttendance.isEmpty()
                ? "NOT MARKED"
                : todaysAttendance.get(0).status();


        Map<String, Object> response = new HashMap<>();

        Map<String, Object> parentInfo = new HashMap<>();
        parentInfo.put("id", parent.getId());
        parentInfo.put("firstName", parent.getFirstName());
        parentInfo.put("lastName", parent.getLastName());
        parentInfo.put("preferredLanguage", parent.getPreferredLanguage());
        response.put("parent", parentInfo);

        StudentSummary studentSummary = sisDataProvider.getStudent(studentId, student.getTenantId()).orElse(null);
        Map<String, Object> studentInfo = new HashMap<>();
        if (studentSummary != null) {
            studentInfo.put("id", studentSummary.id());
            studentInfo.put("firstName", studentSummary.firstName());
            studentInfo.put("lastName", studentSummary.lastName());
            if (studentSummary.gradeName() != null) {
                studentInfo.put("gradeName", studentSummary.gradeName());
                studentInfo.put("sectionName", studentSummary.sectionName());
            }
        }
        response.put("student", studentInfo);

        List<Map<String, Object>> childrenList = children.stream().map(s -> {
            Map<String, Object> c = new HashMap<>();
            c.put("id", s.getId());
            c.put("firstName", s.getFirstName());
            c.put("lastName", s.getLastName());
            if (s.getClassSection() != null) {
                c.put("gradeName", s.getClassSection().getGradeName());
                c.put("sectionName", s.getClassSection().getSectionName());
            }
            return c;
        }).collect(Collectors.toList());
        response.put("children", childrenList);

        Map<String, Object> metrics = new HashMap<>();
        metrics.put("schoolXp", studentMetrics.getSchoolXp());
        metrics.put("parentXp", studentMetrics.getParentXp());
        metrics.put("activeStreak", studentMetrics.getActiveStreak());
        metrics.put("scholarLevel", scholarLevel);
        metrics.put("levelProgress", levelProgress);
        metrics.put("xpToNextLevel", xpToNextLevel);
        metrics.put("totalXp", totalXp);
        response.put("metrics", metrics);

        response.put("attendanceStatus", attendanceStatus);
        response.put("family", family);
        response.put("submissions", submissions);
        response.put("pendingRewards", pendingRewards);
        response.put("parentQuests", parentQuests);
        response.put("parentRewards", parentRewards);
        response.put("subjectPerformance", sisDataProvider.getSubjectPerformance(studentId));

        // Fees for the selected child only. `student` was resolved from this
        // parent's own children above, so the id is already theirs, and the
        // summary service confines its queries to the tenant as well. Null
        // when nothing has been billed -- the app shows no fee card at all
        // rather than a card full of zeroes.
        // What the child has been recognised for. The XP number alone tells a
        // parent nothing; "Shared the blue crayons with Zoya" is the thing that
        // gets talked about at home, which is the whole point of the tile.
        response.put("awards", recognitionService.history(studentId, student.getTenantId()));

        response.put("fees", studentFeeSummaryService
                .forStudents(List.of(studentId), student.getTenantId())
                .get(studentId));

        return response;
    }

    /**
     * A parent asking the school to reduce one instalment.
     *
     * <p>This is a request, not a decision: it sets the invoice's waiver to
     * PENDING and a principal decides, exactly as when the office raises one.
     * Nothing about the amount owed changes until then, which is why the app
     * says "asked" rather than "reduced".
     *
     * <p>The ownership check is the point of this method existing at all.
     * {@code requestWaiver} is scoped to the tenant but not to the family, so
     * called directly it would let any parent request a waiver against any
     * child's invoice in the school -- including seeing, by the error they got
     * back, whether an invoice id existed.
     */
    public Map<String, Object> requestWaiver(UUID invoiceId, BigDecimal amount, String reason,
                                             Authentication authentication) {
        Parent parent = requireParent(authentication);
        List<Student> children = studentRepository.findByParentsContaining(parent);
        if (children.isEmpty()) {
            throw ParentException.badRequest("No student found for this parent.");
        }
        UUID tenantId = children.get(0).getTenantId();

        FeeInvoice invoice = feeInvoiceRepository.findByIdAndTenantId(invoiceId, tenantId).orElse(null);
        boolean mine = invoice != null
                && children.stream().anyMatch(c -> c.getId().equals(invoice.getStudentId()));
        if (!mine) {
            // Same answer for "not yours" and "does not exist", so the response
            // cannot be used to discover other families' invoices.
            throw ParentException.badRequest("That invoice could not be found.");
        }
        if (reason == null || reason.isBlank()) {
            throw ParentException.badRequest("Please say why you are asking, so the school can consider it.");
        }

        feeManagementService.requestWaiver(invoiceId, amount, reason.trim(), tenantId, authentication);
        return Map.of("status", "requested",
                "message", "Sent to the school. They will let you know their decision.");
    }

    public Object subjectPerformance(UUID studentId, Authentication authentication) {
        UUID resolvedId = resolveStudentId(studentId, authentication);
        if (resolvedId == null) {
            throw ParentException.badRequest("No student found");
        }
        return sisDataProvider.getSubjectPerformance(resolvedId);
    }

    public List<Map<String, String>> attendanceLog(UUID studentId, Authentication authentication) {
        UUID resolvedId = resolveStudentId(studentId, authentication);
        if (resolvedId == null) {
            throw ParentException.badRequest("No student found");
        }
        return sisDataProvider.getAttendance(resolvedId, new DateRange(LocalDate.of(2000, 1, 1), LocalDate.now()))
                .stream()
                .sorted((a, b) -> a.date().compareTo(b.date()))
                .map(a -> {
                    Map<String, String> entry = new HashMap<>();
                    entry.put("date", a.date().toString());
                    entry.put("status", a.status());
                    return entry;
                })
                .collect(Collectors.toList());
    }

    public Map<String, Object> busLocation(UUID studentId, Authentication authentication) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        UUID resolvedId = resolveStudentId(studentId, authentication);
        if (resolvedId == null) {
            throw ParentException.badRequest("No student found");
        }
        Student student = studentRepository.findByIdAndTenantId(resolvedId, tenantId).orElse(null);
        UUID busRouteId = (student != null && student.getClassSection() != null)
                ? student.getClassSection().getBusRouteId()
                : null;
        if (busRouteId == null) {
            return Map.of("assigned", false);
        }
        BusRoute route = busRouteRepository.findByIdAndTenantId(busRouteId, tenantId).orElse(null);
        if (route == null) {
            return Map.of("assigned", false);
        }
        Map<String, Object> response = new HashMap<>();
        response.put("assigned", true);
        response.put("routeName", route.getName());
        response.put("latitude", route.getCurrentLatitude());
        response.put("longitude", route.getCurrentLongitude());
        response.put("lastPingAt", route.getLastPingAt());
        return response;
    }

    // ─── Announcements + translation/TTS ────────────────────────────────────

    public List<Map<String, Object>> announcements(Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) {
            return List.of();
        }
        List<Student> children = studentRepository.findByParentsContaining(parent);
        String targetGrade = children.stream()
                .map(Student::getClassSection)
                .filter(cs -> cs != null)
                .map(ClassSection::getGradeName)
                .findFirst()
                .orElse("ALL");

        List<Announcement> announcements = announcementRepository.findByTenantIdAndAcademicYearIdAndTargetGradeIn(
                parent.getTenantId(), parent.getAcademicYearId(), List.of(targetGrade, "ALL"));
        announcements.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        return announcements.stream().map(a -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", a.getId());
            row.put("title", a.getTitle());
            row.put("content", a.getContent());
            row.put("createdAt", a.getCreatedAt());
            return row;
        }).collect(Collectors.toList());
    }

    public Map<String, Object> announcementLocalized(UUID id, String lang, Authentication authentication) {
        Announcement announcement = resolveOwnAnnouncement(id, authentication);
        if (announcement == null) {
            throw ParentException.badRequest("Announcement not found");
        }
        if (!SupportedLanguages.isSupported(lang)) {
            throw ParentException.badRequest("Unsupported language");
        }
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("title", translationService.translate(announcement.getTitle(), lang));
        row.put("content", translationService.translate(announcement.getContent(), lang));
        return row;
    }

    public Map<String, Object> announcementSpeech(UUID id, String lang, Authentication authentication) {
        Announcement announcement = resolveOwnAnnouncement(id, authentication);
        if (announcement == null) {
            throw ParentException.badRequest("Announcement not found");
        }
        if (!SupportedLanguages.isSupported(lang)) {
            throw ParentException.badRequest("Unsupported language");
        }
        String localizedText = translationService.translate(
                announcement.getTitle() + ". " + announcement.getContent(), lang);
        byte[] audio = speechService.synthesizeSpeech(localizedText, lang);
        return Map.of(
                "audioBase64", Base64.getEncoder().encodeToString(audio),
                "contentType", "audio/mpeg");
    }

    @Transactional
    public Map<String, Object> setPreferredLanguage(String language, Authentication authentication) {
        if (!SupportedLanguages.isSupported(language)) {
            throw ParentException.badRequest("Unsupported language");
        }
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) {
            throw ParentException.badRequest("No parent profile found");
        }
        parent.setPreferredLanguage(language);
        parentRepository.save(parent);
        return Map.of("language", language);
    }

    /** An announcement is only visible to a parent if it belongs to their own tenant. */
    private Announcement resolveOwnAnnouncement(UUID id, Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) return null;
        Announcement announcement = announcementRepository.findByIdAndTenantId(id, parent.getTenantId()).orElse(null);
        if (announcement == null) return null;
        return announcement;
    }

    // ─── /api/parent JSON endpoints ─────────────────────────────────────────

    @Transactional
    public Map<String, Object> approveQuestApi(UUID id, Authentication authentication) {
        approveQuest(id, authentication);
        return Map.of("status", "success");
    }

    @Transactional
    public Map<String, Object> assignQuestApi(AssignQuestRequest dto, Authentication authentication) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        Student student = studentRepository.findByIdAndTenantId(dto.getStudentId(), tenantId).orElse(null);
        if (student == null) {
            throw ParentException.badRequest("Student not found");
        }
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) {
            throw ParentException.badRequest("Parent not found");
        }
        if (!student.getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this student");
        }

        ParentQuest quest = new ParentQuest();
        quest.setId(UUID.randomUUID());
        String taskDesc = dto.getTitle();
        if (dto.getDescription() != null && !dto.getDescription().trim().isEmpty()) {
            taskDesc += ": " + dto.getDescription();
        }
        quest.setTaskDescription(taskDesc);
        quest.setXpBounty(dto.getXpReward());
        quest.setStatus("PENDING");
        quest.setCreatedAt(java.time.Instant.now());
        quest.setStudent(student);
        quest.setParent(parent);
        quest.setTenantId(student.getTenantId());
        quest.setAcademicYearId(student.getAcademicYearId());
        parentQuestRepository.save(quest);

        return Map.of("status", "success", "questId", quest.getId());
    }

    /**
     * The parent renames a quest or changes its XP, any time before approving
     * it. Approved quests are paid and stay as they were; the rows that pay a
     * daily quest's days are changed from the daily quest, not here.
     */
    @Transactional
    public Map<String, Object> editQuestApi(UUID id, String title, Integer xpReward, Authentication authentication) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        ParentQuest quest = parentQuestRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> ParentException.badRequest("Quest not found"));
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null || !quest.getStudent().getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this quest");
        }
        String desc = quest.getTaskDescription() == null ? "" : quest.getTaskDescription();
        if (desc.startsWith("\uD83D\uDD01 ") || desc.startsWith("\uD83C\uDFC1 ")) {
            throw ParentException.badRequest("Change this from the daily quest instead.");
        }
        String t = title == null ? desc : title.trim();
        if (t.isEmpty() || t.length() > 120) {
            throw ParentException.badRequest("Give the quest a name of up to 120 characters.");
        }
        int xp = xpReward == null ? quest.getXpBounty() : xpReward;
        if (xp < 1 || xp > AssignQuestRequest.MAX_XP_REWARD) {
            throw ParentException.badRequest("A quest is worth 1 to " + AssignQuestRequest.MAX_XP_REWARD + " XP.");
        }
        if (parentQuestRepository.editIfNotApproved(id, tenantId, t, xp) == 0) {
            throw ParentException.conflict("This quest is already approved, so it can't be changed.");
        }
        quest.setTaskDescription(t);
        quest.setXpBounty(xp);
        return Map.of("status", "success", "questId", id, "title", t, "xpReward", xp);
    }

    public List<Map<String, Object>> childAttendance(Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        Student child = resolveChildForParent(parent);
        if (child == null) {
            return List.of();
        }
        return sisDataProvider.getAttendance(child.getId(), DateRange.lastDays(60)).stream()
                .map(a -> Map.<String, Object>of(
                        "date", a.date().toString(),
                        "status", a.status(),
                        "dayOfWeek", a.date().getDayOfWeek().toString()))
                .collect(Collectors.toList());
    }

    public Object childSyllabus(Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        Student child = resolveChildForParent(parent);
        if (child == null) {
            return Map.of();
        }
        return studentProgressService.getProgressByStudent(child.getId(), child.getTenantId());
    }

    public Object childProgress(UUID studentId, Authentication authentication) {
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null) {
            throw ParentException.forbidden("No parent record found");
        }
        List<Student> linkedStudents = studentRepository.findByParentsContaining(parent);
        Student targetStudent = linkedStudents.stream().filter(s -> s.getId().equals(studentId)).findFirst()
                .orElseThrow(() -> ParentException.forbidden("Not authorized to view this student's progress"));
        return studentProgressService.getProgressByStudent(studentId, targetStudent.getTenantId());
    }

    // ─── /web/parent form-post actions ──────────────────────────────────────

    @Transactional
    public void approveReward(UUID id, Authentication authentication) {
        ParentReward reward = requireOwnedReward(id, authentication);
        reward.setStatus("APPROVED");
        parentRewardRepository.saveAndFlush(reward);
    }

    @Transactional
    public void holdReward(UUID id, Authentication authentication) {
        ParentReward reward = requireOwnedReward(id, authentication);
        reward.setStatus("HELD");
        parentRewardRepository.saveAndFlush(reward);
    }

    @Transactional
    public void releaseReward(UUID id, Authentication authentication) {
        ParentReward reward = requireOwnedReward(id, authentication);
        reward.setStatus("DELIVERED");
        parentRewardRepository.saveAndFlush(reward);
    }

    @Transactional
    public void assignTask(UUID studentId, String taskDescription, Integer xpBounty, Authentication authentication) {
        Parent parent = requireParent(authentication);
        Student student = studentRepository.findByIdAndTenantId(studentId, parent.getTenantId())
                .orElseThrow(() -> ParentException.badRequest("Invalid student ID"));
        if (!student.getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this student");
        }
        ParentQuest quest = new ParentQuest();
        quest.setId(UUID.randomUUID());
        quest.setParent(parent);
        quest.setStudent(student);
        quest.setTaskDescription(taskDescription);
        quest.setXpBounty(xpBounty);
        quest.setStatus("PENDING");
        quest.setCreatedAt(java.time.Instant.now());
        quest.setTenantId(parent.getTenantId());
        quest.setAcademicYearId(parent.getAcademicYearId());
        parentQuestRepository.saveAndFlush(quest);
    }

    @Transactional
    public void addReward(UUID studentId, String rewardTitle, Integer xpCost, Authentication authentication) {
        Parent parent = requireParent(authentication);
        Student student = studentRepository.findByIdAndTenantId(studentId, parent.getTenantId())
                .orElseThrow(() -> ParentException.badRequest("Invalid student ID"));
        if (!student.getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this student");
        }
        ParentReward reward = new ParentReward();
        reward.setId(UUID.randomUUID());
        reward.setParent(parent);
        reward.setStudent(student);
        reward.setRewardTitle(rewardTitle);
        reward.setXpCost(xpCost);
        reward.setStatus("AVAILABLE");
        reward.setCreatedAt(java.time.Instant.now());
        reward.setTenantId(student.getTenantId());
        reward.setAcademicYearId(student.getAcademicYearId());
        parentRewardRepository.saveAndFlush(reward);
    }

    @Transactional
    public void approveQuestWeb(UUID id, Authentication authentication) {
        approveQuest(id, authentication);
    }

    /**
     * Statuses a claimed quest can be approved from: the one both claims write
     * now, and the one the phone wrote before that was fixed.
     */
    private static final List<String> AWAITING_APPROVAL = List.of("COMPLETED_AWAITING_APPROVAL", "AWAITING_APPROVAL");

    /**
     * Approves a claimed quest and pays its XP, once. The web form and the
     * dashboard button both land here; a second click, a second tab or a quest
     * that was never claimed gets a 409 and pays nothing.
     */
    private void approveQuest(UUID id, Authentication authentication) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        ParentQuest quest = parentQuestRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> ParentException.badRequest("Quest not found"));
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null || !quest.getStudent().getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this quest");
        }
        if (parentQuestRepository.approveIfAwaiting(id, tenantId, AWAITING_APPROVAL) == 0) {
            throw ParentException.conflict("This quest is not waiting for approval. It may already be approved.");
        }
        // Keep the loaded entity in step with the row, so a later flush of it
        // does not write the old status back.
        quest.setStatus("APPROVED");
        quest.setApprovedAt(java.time.Instant.now());
        parentQuestRepository.save(quest);

        Student student = quest.getStudent();
        StudentMetric metric = studentMetricRepository.findByStudentId(student.getId()).orElse(null);
        if (metric == null) {
            metric = new StudentMetric();
            metric.setId(UUID.randomUUID());
            metric.setStudent(student);
            metric.setTenantId(student.getTenantId());
            metric.setAcademicYearId(student.getAcademicYearId());
            metric.setSchoolXp(0);
            metric.setParentXp(0);
            metric.setActiveStreak(0);
        }
        int currentParentXp = metric.getParentXp() != null ? metric.getParentXp() : 0;
        metric.setParentXp(currentParentXp + quest.getXpBounty());
        studentMetricRepository.saveAndFlush(metric);
    }

    private ParentReward requireOwnedReward(UUID id, Authentication authentication) {
        UUID tenantId = currentUserService.getCurrentTenantId(authentication).orElse(null);
        ParentReward reward = parentRewardRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> ParentException.badRequest("Invalid parent reward ID: " + id));
        Parent parent = currentUserService.getCurrentParent(authentication).orElse(null);
        if (parent == null || !reward.getStudent().getParents().contains(parent)) {
            throw ParentException.forbidden("Not authorized for this reward");
        }
        return reward;
    }

    // ─── Rewards from the app (family accounts use these most) ──────────────

    public static final int MAX_REWARD_XP = 10000;

    @Transactional
    public Map<String, Object> addRewardApi(UUID studentId, String title, Integer xpCost, Authentication authentication) {
        String t = title == null ? "" : title.trim();
        if (t.isEmpty() || t.length() > 80) {
            throw ParentException.badRequest("Give the reward a name of up to 80 characters.");
        }
        if (xpCost == null || xpCost < 1 || xpCost > MAX_REWARD_XP) {
            throw ParentException.badRequest("A reward costs between 1 and " + MAX_REWARD_XP + " XP.");
        }
        if (studentId == null) {
            throw ParentException.badRequest("Choose which child the reward is for.");
        }
        addReward(studentId, t, xpCost, authentication);
        return Map.of("status", "success");
    }

    /** approve / hold a reward a child asked for, or mark one as given. */
    @Transactional
    public Map<String, Object> decideRewardApi(UUID id, String action, Authentication authentication) {
        switch (action == null ? "" : action) {
            case "approve" -> approveReward(id, authentication);
            case "hold" -> holdReward(id, authentication);
            case "deliver" -> releaseReward(id, authentication);
            default -> throw ParentException.badRequest("Unknown action: " + action);
        }
        return Map.of("status", "success");
    }
}
