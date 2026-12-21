package com.concept.demoschool.app;

import com.concept.academics.app.SubjectService;
import com.concept.academics.data.Assessment;
import com.concept.academics.data.Subject;
import com.concept.admissions.app.AdmissionViews.EnquiryView;
import com.concept.admissions.app.AdmissionViews.NewEnquiry;
import com.concept.admissions.app.AdmissionsService;
import com.concept.admissions.data.AdmissionEnquiry;
import com.concept.announcement.Announcement;
import com.concept.announcement.AnnouncementService;
import com.concept.assessment.app.AssessmentService;
import com.concept.assessment.app.BulkScoreEntryRequest;
import com.concept.assessment.app.CreateAssessmentRequest;
import com.concept.assignment.app.SubjectAssignmentService;
import com.concept.demoschool.data.DemoAttendanceWriter;
import com.concept.demoschool.data.DemoClassSectionRepository;
import com.concept.demoschool.data.DemoEnquiryRepository;
import com.concept.demoschool.data.DemoStudentRepository;
import com.concept.demoschool.data.DemoSubmissionRepository;
import com.concept.curriculum.app.CurriculumAdminService;
import com.concept.devtools.TenantPurgeService;
import com.concept.family.app.DailyQuestService;
import com.concept.fees.app.FeeManagementService;
import com.concept.fees.app.FeePlanService;
import com.concept.fees.app.InvoiceScheduleService;
import com.concept.fees.data.FeeInvoice;
import com.concept.parent.app.AssignQuestRequest;
import com.concept.parent.app.ParentService;
import com.concept.recognition.app.RecognitionService;
import com.concept.roster.app.StudentAdminService;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.Student;
import com.concept.staff.app.StaffService;
import com.concept.tasks.app.CreateTaskRequest;
import com.concept.tasks.app.TasksService;
import com.concept.tasks.data.TeacherTask;
import com.concept.tenant.SchoolType;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantOnboardingService;
import com.concept.tenup.app.TenupChapterCatalog;
import com.concept.tenant.TenantRepository;
import com.concept.timetable.app.TimetableEntryRequest;
import com.concept.timetable.app.TimetableService;
import com.concept.user.UserRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static com.concept.demoschool.app.DemoSchoolPlan.*;

/**
 * Builds, and rebuilds, ACADIA's demo school: the fictional Sunrise Public
 * School that the team signs in to when showing ACADIA to a school.
 *
 * <p>The school is made through the same use cases a real school goes through
 * -- onboarding, inviting staff, registering pupils, setting homework, entering
 * marks, fee plans, admissions -- signed in as the demo's own admin, teachers
 * and parent. So what a visitor sees is what a school would have after a few
 * weeks of real use, and it stays right as those features change: a demo built
 * from hand-written rows would quietly drift from the product.
 *
 * <p>Only the tenant marked {@code is_demo} is ever torn down, and that check
 * sits in the purge itself ({@link TenantPurgeService#purgeDemoSchool}), not
 * here: a mistake in this class cannot reach a real school.
 */
@Service
public class DemoSchoolService {

    private static final Logger log = LoggerFactory.getLogger(DemoSchoolService.class);

    /** What a successful build produced, for the log and the reset message. */
    public record Built(UUID tenantId, int staff, int pupils, int homework, int marks, int attendance,
                        int invoices, int enquiries) {}

    private final TenantRepository tenantRepository;
    private final TenantOnboardingService onboarding;
    private final TenantPurgeService purge;
    private final StaffService staffService;
    private final SubjectService subjectService;
    private final SubjectAssignmentService assignments;
    private final StudentAdminService students;
    private final TimetableService timetable;
    private final TasksService tasks;
    private final AssessmentService assessments;
    private final FeePlanService feePlans;
    private final InvoiceScheduleService invoices;
    private final FeeManagementService feeManagement;
    private final AnnouncementService announcements;
    private final AdmissionsService admissions;
    private final DailyQuestService dailyQuests;
    private final ParentService parents;
    private final RecognitionService recognition;
    private final DemoClassSectionRepository sectionRepository;
    private final DemoStudentRepository studentRepository;
    private final DemoSubmissionRepository submissionRepository;
    private final DemoEnquiryRepository enquiryRepository;
    private final DemoAttendanceWriter attendanceWriter;
    private final CurriculumAdminService curriculum;
    private final TenupChapterCatalog tenupChapters;
    private final Clock clock;

    /**
     * The purge and the attendance batch go straight to the database. Pending
     * entity writes are flushed before them, and the purge's victims evicted
     * after, so the persistence context never disagrees with the tables.
     */
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    public DemoSchoolService(TenantRepository tenantRepository, TenantOnboardingService onboarding,
                             TenantPurgeService purge, StaffService staffService, SubjectService subjectService,
                             SubjectAssignmentService assignments, StudentAdminService students,
                             TimetableService timetable, TasksService tasks, AssessmentService assessments,
                             FeePlanService feePlans, InvoiceScheduleService invoices,
                             FeeManagementService feeManagement, AnnouncementService announcements,
                             AdmissionsService admissions, DailyQuestService dailyQuests, ParentService parents,
                             RecognitionService recognition, DemoClassSectionRepository sectionRepository,
                             DemoStudentRepository studentRepository, DemoSubmissionRepository submissionRepository,
                             DemoEnquiryRepository enquiryRepository, DemoAttendanceWriter attendanceWriter,
                             CurriculumAdminService curriculum, TenupChapterCatalog tenupChapters,
                             Optional<Clock> clock) {
        this.tenantRepository = tenantRepository;
        this.onboarding = onboarding;
        this.purge = purge;
        this.staffService = staffService;
        this.subjectService = subjectService;
        this.assignments = assignments;
        this.students = students;
        this.timetable = timetable;
        this.tasks = tasks;
        this.assessments = assessments;
        this.feePlans = feePlans;
        this.invoices = invoices;
        this.feeManagement = feeManagement;
        this.announcements = announcements;
        this.admissions = admissions;
        this.dailyQuests = dailyQuests;
        this.parents = parents;
        this.recognition = recognition;
        this.sectionRepository = sectionRepository;
        this.studentRepository = studentRepository;
        this.submissionRepository = submissionRepository;
        this.enquiryRepository = enquiryRepository;
        this.attendanceWriter = attendanceWriter;
        this.curriculum = curriculum;
        this.tenupChapters = tenupChapters;
        this.clock = clock.orElse(Clock.systemDefaultZone());
    }

    /** The demo school, if it has been built. */
    @Transactional(readOnly = true)
    public Optional<UUID> demoTenantId() {
        return tenantRepository.findFirstByDemoTrue().map(Tenant::getId);
    }

    /** Whether this tenant is the demo school. */
    @Transactional(readOnly = true)
    public boolean isDemo(UUID tenantId) {
        return tenantId != null && tenantRepository.findById(tenantId).map(Tenant::isDemo).orElse(false);
    }

    /** Builds the demo school unless it already exists. */
    @Transactional
    public Optional<Built> ensure(String password) {
        if (tenantRepository.findFirstByDemoTrue().isPresent()) {
            return Optional.empty();
        }
        return Optional.of(build(password));
    }

    /** Wipes the demo school and builds it again from the plan. */
    @Transactional
    public Built reset(String password) {
        requirePassword(password);
        entityManager.flush();
        tenantRepository.findFirstByDemoTrue().ifPresent(t -> purge.purgeDemoSchool(t.getId()));
        entityManager.clear();
        return build(password);
    }

    // ─── The build ────────────────────────────────────────────────────────

    private Built build(String password) {
        requirePassword(password);
        LocalDate today = LocalDate.now(clock);

        TenantOnboardingService.NewSchool school = onboarding.createSchool(SCHOOL_NAME, SUBDOMAIN,
                email("admin"), password, STAFF.get(0).fullName(), SchoolType.SECONDARY);
        Tenant tenant = school.tenant;
        tenant.setDemo(true);
        tenant.setOnboardingCompleted(true);
        tenantRepository.save(tenant);
        UUID tenantId = tenant.getId();
        UUID yearId = school.academicYear.getId();
        Authentication admin = auth(email("admin"), "ADMIN");

        // Staff.
        Map<String, UUID> staffIds = new HashMap<>();
        staffIds.put("admin", school.adminUser.getId());
        for (Staff s : STAFF) {
            if (s.role() == Role.ADMIN) continue;
            UserRole role = s.role() == Role.PRINCIPAL ? UserRole.PRINCIPAL : UserRole.TEACHER;
            staffIds.put(s.login(), staffService.addStaff(s.fullName(), email(s.login()), password, role,
                    tenantId, yearId, admin));
        }
        Map<String, Staff> teacherFor = new HashMap<>();
        for (Staff s : STAFF) {
            if (s.subject() != null) teacherFor.put(s.subject(), s);
        }

        // Subjects: the school's defaults, with the language taught here named.
        Map<String, Subject> subjects = new LinkedHashMap<>();
        for (Subject subject : subjectService.listAllSubjects(tenantId)) {
            subjects.put(subject.getCode(), subject);
        }
        Subject language = subjects.get("LANGUAGE");
        if (language != null) {
            subjects.put("LANGUAGE", subjectService.renameSubject(language.getId(), LANGUAGE_NAME, tenantId));
        }
        List<UUID> subjectIds = SUBJECTS.stream().map(code -> subjects.get(code).getId()).toList();
        SECTIONS.stream().map(Section::grade).distinct()
                .forEach(grade -> subjectService.assignSubjectsToGrade(tenantId, yearId, grade, subjectIds));

        // Classes, each with its class teacher and a teacher per subject.
        List<ClassSection> sections = new ArrayList<>();
        for (Section plan : SECTIONS) {
            ClassSection cs = new ClassSection();
            cs.setId(UUID.randomUUID());
            cs.setTenantId(tenantId);
            cs.setAcademicYearId(yearId);
            cs.setGradeName(plan.grade());
            cs.setSectionName(plan.name());
            cs.setRoomNumber(plan.room());
            STAFF.stream().filter(s -> plan.key().equals(s.homeClass())).findFirst()
                    .ifPresent(s -> cs.setTeacherId(staffIds.get(s.login())));
            sections.add(sectionRepository.save(cs));
        }
        for (int i = 0; i < SECTIONS.size(); i++) {
            for (String code : SUBJECTS) {
                Staff teacher = teacherFor.get(code);
                boolean home = SECTIONS.get(i).key().equals(teacher.homeClass());
                assignments.assignSubject(staffIds.get(teacher.login()), sections.get(i).getId(),
                        subjects.get(code).getDisplayName(), home, tenantId);
            }
        }

        // Pupils. Arjun signs in to the app, and so does his father.
        Map<Integer, List<Student>> pupils = new HashMap<>();
        UUID arjunId = null;
        for (int i = 0; i < SECTIONS.size(); i++) {
            Section plan = SECTIONS.get(i);
            List<Pupil> roll = pupilsOf(i);
            for (int p = 0; p < roll.size(); p++) {
                Pupil pupil = roll.get(p);
                boolean featured = i == 0 && p == 0;
                students.addStudent(pupil.firstName(), pupil.lastName(), rollNumber(plan, p), sections.get(i).getId(),
                        featured ? email(STUDENT_LOGIN) : null, featured ? password : null,
                        featured ? null : pupil.guardianFirst(), featured ? null : pupil.guardianLast(), null,
                        tenantId, yearId, admin);
            }
            List<Student> saved = studentRepository
                    .findByTenantIdAndClassSection_IdOrderByRollNumberAsc(tenantId, sections.get(i).getId());
            // Registered today, but in the story they joined when the year began:
            // fees bill from the admission date, and a June pupil's Term 2 is overdue.
            for (Student s : saved) {
                s.setAdmissionDate(school.academicYear.getStartDate());
                studentRepository.save(s);
            }
            pupils.put(i, saved);
            if (i == 0) {
                arjunId = saved.get(0).getId();
                Pupil arjun = roll.get(0);
                students.addParent(arjun.guardianFirst(), arjun.guardianLast(), null, arjunId,
                        email(PARENT_LOGIN), password, tenantId, yearId, admin);
            }
        }
        int pupilCount = pupils.values().stream().mapToInt(List::size).sum();

        // Timetable: five periods a day, every subject every day.
        for (int i = 0; i < SECTIONS.size(); i++) {
            for (int d = 0; d < DAY_CODES.length; d++) {
                for (int p = 0; p < PERIODS.length; p++) {
                    String code = subjectFor(i, d, p);
                    TimetableEntryRequest entry = new TimetableEntryRequest();
                    entry.setClassSectionId(sections.get(i).getId());
                    entry.setTeacherId(staffIds.get(teacherFor.get(code).login()));
                    entry.setDayOfWeek(DAY_CODES[d]);
                    entry.setPeriodNumber(p + 1);
                    entry.setStartTime(PERIODS[p][0]);
                    entry.setEndTime(PERIODS[p][1]);
                    entry.setSubjectName(subjects.get(code).getDisplayName());
                    entry.setRoomNumber(code.equals("SCIENCE") ? "Science Lab" : SECTIONS.get(i).room());
                    timetable.adminCreate(entry, admin);
                }
            }
        }

        // Homework, set by each subject's teacher for every class.
        Map<String, UUID> grade6aTasks = new HashMap<>();
        int homeworkCount = 0;
        for (int i = 0; i < SECTIONS.size(); i++) {
            for (Homework hw : HOMEWORK) {
                Staff teacher = teacherFor.get(hw.subject());
                CreateTaskRequest req = new CreateTaskRequest();
                req.setTitle(hw.title());
                req.setDescription(hw.description());
                req.setSubjectCode(hw.subject());
                req.setTaskType(hw.type());
                req.setStandard(SECTIONS.get(i).standard());
                req.setAssignedToClass(true);
                req.setClassSectionId(sections.get(i).getId());
                req.setXpReward(hw.xp());
                req.setDueDate(today.plusDays(hw.dueInDays()));
                TeacherTask task = (TeacherTask) tasks.createTask(req, auth(email(teacher.login()), "TEACHER"));
                homeworkCount++;
                if (i == 0) grade6aTasks.put(hw.title(), task.getId());
            }
        }
        // Arjun has handed two of them in, and both have been checked with a comment.
        Authentication arjun = auth(email(STUDENT_LOGIN), "STUDENT");
        for (Checked checked : CHECKED) {
            UUID taskId = grade6aTasks.get(checked.title());
            tasks.submitTaskForCurrentStudent(taskId, "Done, please check.", List.of(), arjun);
            UUID finalArjun = arjunId;
            submissionRepository.findFirstByStudentIdAndTeacherTaskId(finalArjun, taskId)
                    .ifPresent(s -> tasks.approveXp(s.getId(), checked.feedback(), tenantId));
        }

        // Unit test marks.
        int markCount = 0;
        for (int i = 0; i < SECTIONS.size(); i++) {
            for (Test test : TESTS) {
                Authentication teacher = auth(email(teacherFor.get(test.subject()).login()), "TEACHER");
                CreateAssessmentRequest req = new CreateAssessmentRequest();
                req.setTitle(test.title());
                req.setSubjectCode(test.subject());
                req.setClassSectionId(sections.get(i).getId());
                req.setTerm("TERM1");
                req.setMaxScore(100);
                req.setAssessmentDate(today.minusDays(test.daysAgo()));
                Assessment created = (Assessment) assessments.createAssessment(req, teacher);
                List<BulkScoreEntryRequest.ScoreEntry> scores = new ArrayList<>();
                for (Student s : pupils.get(i)) {
                    BulkScoreEntryRequest.ScoreEntry e = new BulkScoreEntryRequest.ScoreEntry();
                    e.setStudentId(s.getId());
                    e.setScore(markFor(s.getRollNumber(), test.subject()));
                    scores.add(e);
                }
                BulkScoreEntryRequest bulk = new BulkScoreEntryRequest();
                bulk.setScores(scores);
                assessments.enterScores(created.getId(), bulk, teacher);
                markCount += scores.size();
            }
        }

        // A month of registers, leaving today's to be taken in the demo.
        List<DemoAttendanceWriter.Mark> marks = new ArrayList<>();
        for (LocalDate day : schoolDaysBefore(today, ATTENDANCE_DAYS)) {
            for (int i = 0; i < SECTIONS.size(); i++) {
                for (Student s : pupils.get(i)) {
                    marks.add(new DemoAttendanceWriter.Mark(s.getId(), sections.get(i).getId(), day,
                            attendanceFor(s.getRollNumber(), day.toString())));
                }
            }
        }
        entityManager.flush();
        int attendanceCount = attendanceWriter.write(tenantId, yearId, marks);

        // Fees: three terms a year. Term 1 is paid by all; most have paid Term 2.
        int invoiceCount = 0;
        for (String grade : SECTIONS.stream().map(Section::grade).distinct().toList()) {
            int standard = Integer.parseInt(grade.replaceAll("\\D", ""));
            BigDecimal term = BigDecimal.valueOf(annualFee(standard) / 3);
            List<FeePlanService.InstalmentSpec> specs = new ArrayList<>();
            for (int t = 0; t < TERMS.length; t++) {
                specs.add(new FeePlanService.InstalmentSpec(TERMS[t], term, TERM_DUE_OFFSETS[t]));
            }
            feePlans.savePlanApproved(grade, specs, tenantId, yearId, admin);
        }
        for (List<Student> roll : pupils.values()) {
            for (Student s : roll) {
                List<FeeInvoice> billed = new ArrayList<>(invoices.generateForStudent(s.getId(), tenantId, null, null, admin));
                billed.sort(Comparator.comparing(FeeInvoice::getDueDate, Comparator.nullsLast(Comparator.naturalOrder())));
                invoiceCount += billed.size();
                for (int t = 0; t < billed.size(); t++) {
                    boolean paid = t == 0 || (t == 1 && paidTerm2(s.getRollNumber()));
                    if (paid) {
                        feeManagement.recordPayment(billed.get(t).getId(), billed.get(t).getAmountDue(), "UPI",
                                tenantId, admin);
                    }
                }
            }
        }

        // The Maths syllabus of each class, one topic per chapter of the 2026-27
        // CBSE book as TenUp lists it. Named exactly as TenUp names them, so
        // where the school has TenUp switched on each topic gets Practise, and a
        // demo shows the whole loop: syllabus, chapter check, score back, ticked.
        for (Integer standard : SECTIONS.stream().map(Section::grade).distinct().map(DemoSchoolPlan::standardOf).toList()) {
            int order = 1;
            for (TenupChapterCatalog.Chapter ch : tenupChapters.chapters().stream()
                    .filter(c -> c.grade() == standard).toList()) {
                curriculum.create(tenantId, yearId, SYLLABUS_SUBJECT, standard, ch.name(), order++, SYLLABUS_XP);
            }
        }

        // Notices from the principal.
        for (Notice n : NOTICES) {
            Announcement a = new Announcement();
            a.setId(UUID.randomUUID());
            a.setTenantId(tenantId);
            a.setAcademicYearId(yearId);
            a.setCreatedBy(staffIds.get("principal"));
            a.setTargetGrade(n.grade());
            a.setTitle(n.title());
            a.setContent(n.content());
            a.setCreatedAt(LocalDateTime.now(clock).minusDays(n.daysAgo()));
            announcements.createAnnouncement(a);
        }

        // The admissions desk.
        int enquiryCount = 0;
        for (Enquiry e : ENQUIRIES) {
            EnquiryView view = admissions.create(tenantId, yearId,
                    new NewEnquiry(e.source(), e.parent(), e.phone(), e.child(), e.classWanted(), null, e.note()), admin);
            if (!"NEW".equals(e.status())) {
                admissions.changeStatus(tenantId, view.id(), e.status(), admin);
            }
            enquiryCount++;
        }
        enquiryCount += agentEnquiries(tenantId, yearId);

        // At home: what Arjun's father has set up, and the praise he has earned at school.
        Authentication parent = auth(email(PARENT_LOGIN), "PARENT");
        for (DailyHabit habit : DAILY_HABITS) {
            dailyQuests.create(new DailyQuestService.CreateRequest(arjunId, habit.title(), habit.emoji(),
                    habit.xpPerDay(), habit.targetDays(), null, false, 2), parent);
        }
        for (HomeQuest q : HOME_QUESTS) {
            AssignQuestRequest req = new AssignQuestRequest();
            req.setTitle(q.title());
            req.setDescription(q.description());
            req.setXpReward(q.xp());
            req.setStudentId(arjunId);
            parents.assignQuestApi(req, parent);
        }
        for (StoreItem item : STORE) {
            parents.addRewardApi(arjunId, item.title(), item.cost(), parent);
        }
        Authentication classTeacher = auth(email(teacherFor.get("MATHEMATICS").login()), "TEACHER");
        for (Praise praise : PRAISE) {
            recognition.award(pupils.get(0).get(praise.pupil()).getId(), praise.badge(), praise.reason(),
                    tenantId, classTeacher);
        }

        Built built = new Built(tenantId, staffIds.size(), pupilCount, homeworkCount, markCount, attendanceCount,
                invoiceCount, enquiryCount);
        log.info("Demo school built: {}", built);
        return built;
    }

    /** Two calls the admissions line answered, as the checked webhook would have filed them. */
    private int agentEnquiries(UUID tenantId, UUID yearId) {
        String[][] calls = {
                {"Ramesh Gowda", "+919845098450", "Pranav", "Grade 5",
                        "Asked about Grade 5 fees and whether the bus covers HSR Layout. Wants to visit this week."},
                {null, "+918877665544", null, null, null},
        };
        Instant now = Instant.now(clock);
        int n = 0;
        for (String[] c : calls) {
            AdmissionEnquiry e = new AdmissionEnquiry();
            e.setId(UUID.randomUUID());
            e.setTenantId(tenantId);
            e.setAcademicYearId(yearId);
            e.setSource("PHONE_AGENT");
            e.setStatus("NEW");
            e.setParentName(c[0]);
            e.setPhone(c[1]);
            e.setChildName(c[2]);
            e.setClassWanted(c[3]);
            e.setSummary(c[4]);
            e.setExternalCallId("demo-call-" + (n + 1));
            e.setVerified(true);
            e.setCreatedAt(now.minusSeconds(3600L * (n + 2)));
            e.setUpdatedAt(e.getCreatedAt());
            enquiryRepository.save(e);
            n++;
        }
        return n;
    }

    /** The last {@code count} weekdays before today, newest first. */
    static List<LocalDate> schoolDaysBefore(LocalDate today, int count) {
        List<LocalDate> days = new ArrayList<>();
        LocalDate day = today.minusDays(1);
        while (days.size() < count) {
            if (day.getDayOfWeek() != DayOfWeek.SATURDAY && day.getDayOfWeek() != DayOfWeek.SUNDAY) {
                days.add(day);
            }
            day = day.minusDays(1);
        }
        return days;
    }

    static void requirePassword(String password) {
        if (password == null || password.length() < 8) {
            throw new IllegalStateException("The demo school needs DEMO_SCHOOL_PASSWORD of at least 8 characters");
        }
    }

    /** Acting as one of the demo's own people, the way a signed-in request would. */
    private static Authentication auth(String email, String role) {
        return new UsernamePasswordAuthenticationToken(email, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
