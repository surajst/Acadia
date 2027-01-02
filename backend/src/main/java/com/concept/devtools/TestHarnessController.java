package com.concept.devtools;
import com.concept.fees.app.FeeManagementService;
import com.concept.assignment.app.SubjectAssignmentService;
import com.concept.oversight.data.StudentProgressRepository;
import com.concept.shared.data.AcademicSubmissionRepository;
import com.concept.parent.data.ParentRewardRepository;
import com.concept.parent.data.ParentQuestRepository;
import com.concept.parent.data.ParentQuest;
import com.concept.rewards.data.RewardItemRepository;
import com.concept.tasks.data.TaskType;
import com.concept.tasks.data.TeacherTaskRepository;
import com.concept.tasks.data.TeacherTask;
import com.concept.assignment.data.SubjectAssignmentRepository;
import com.concept.assignment.data.SubjectAssignment;
import com.concept.notification.data.NotificationRepository;
import com.concept.notification.data.Notification;
import com.concept.fees.data.FeeTransactionRepository;
import com.concept.fees.data.FeeInvoiceRepository;
import com.concept.shared.data.AttendanceStatus;
import com.concept.shared.data.AttendanceRepository;
import com.concept.shared.data.Attendance;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ParentRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.StudentRepository;
import com.concept.shared.data.Student;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.user.User;
import com.concept.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Dev-only test harness. Hosts {@code /test/reset}, which reseeds a deterministic
 * demo dataset (the Arjun Sharma student, quests, tasks, attendance, fees, etc.)
 * that the Playwright suite relies on. Every path is hard-gated behind
 * {@code app.dev-mode}; in production the endpoint 403s and does nothing.
 *
 * <p>Extracted verbatim from StudentPortalController so that controller holds
 * only real student-facing endpoints and not several hundred lines of seeding.
 */
@Controller
public class TestHarnessController {

    @Autowired private StudentRepository studentRepository;
    @Autowired private StudentMetricRepository studentMetricRepository;
    @Autowired private AcademicSubmissionRepository academicSubmissionRepository;
    @Autowired private RewardItemRepository rewardItemRepository;
    @Autowired private ParentRepository parentRepository;
    @Autowired private ParentRewardRepository parentRewardRepository;
    @Autowired private ParentQuestRepository parentQuestRepository;
    @Autowired private FeeInvoiceRepository feeInvoiceRepository;
    @Autowired private FeeTransactionRepository feeTransactionRepository;
    @Autowired private FeeManagementService feeManagementService;
    @Autowired private StudentProgressRepository studentProgressRepository;
    @Autowired private com.concept.tenup.data.TenupResultRepository tenupResultRepository;
    @Autowired private TeacherTaskRepository teacherTaskRepository;
    @Autowired private com.concept.access.data.RoleFeatureAccessRepository roleFeatureAccessRepository;
    @Autowired private com.concept.access.data.UserSchoolRoleRepository userSchoolRoleRepository;
    @Autowired private com.concept.access.data.UserFeatureAccessRepository userFeatureAccessRepository;
    @Autowired private com.concept.nursery.data.DailyReportRepository nurseryDailyReportRepository;
    @Autowired private com.concept.nursery.data.ClassDayRepository nurseryClassDayRepository;
    @Autowired private com.concept.nursery.data.PickupRepository nurseryPickupRepository;
    @Autowired private com.concept.nursery.data.ObservationRepository nurseryObservationRepository;
    @Autowired private com.concept.nursery.data.TermReportAreaRepository nurseryTermReportAreaRepository;
    @Autowired private com.concept.nursery.data.TermReportRepository nurseryTermReportRepository;
    @Autowired private com.concept.access.data.SchoolRoleAccessRepository schoolRoleAccessRepository;
    @Autowired private com.concept.access.data.SchoolRoleRepository schoolRoleRepository;
    @Autowired private com.concept.access.data.UserHomeScreenRepository userHomeScreenRepository;
    @Autowired private com.concept.video.data.LearningVideoRepository learningVideoRepository;
    @Autowired private com.concept.video.data.VideoViewRepository videoViewRepository;
    @Autowired private AttendanceRepository attendanceRepository;
    @Autowired private SubjectAssignmentRepository subjectAssignmentRepository;
    @Autowired private SubjectAssignmentService subjectAssignmentService;
    @Autowired private ClassSectionRepository classSectionRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private com.concept.user.UserPhotoRepository userPhotoRepository;
    @Autowired private NotificationRepository notificationRepository;
    /**
     * Optional on purpose: the seeder is @ConditionalOnProperty(dev-mode=true),
     * so in a production context the bean does not exist. A required injection
     * here fails the whole ApplicationContext when dev-mode is off -- which is
     * exactly the configuration TestHarnessSecurityTest loads to prove this
     * endpoint 403s in production. Only the dev-mode path below uses it.
     */
    @Autowired(required = false) private com.concept.ScreenContentSeeder screenContentSeeder;

    @Value("${app.dev-mode:false}")
    private boolean devMode;

    @Autowired private TenantPurgeService tenantPurgeService;
    @Autowired private com.concept.tenant.TenantRepository tenantRepositoryForPurge;

    /**
     * Deletes a whole tenant, addressed by subdomain so a test can clean up using
     * the value it generated at signup without having to learn the tenant id.
     *
     * <p>Dev-mode only, like everything else here. This exists so end-to-end
     * tests that sign up real schools do not leave a permanent tenant behind on
     * every run; it is not the basis for a product offboarding feature. See
     * {@link TenantPurgeService} for why that needs its own design.
     */
    /**
     * Puts an existing staff member back into PENDING. Dev-mode only.
     *
     * <p>It exists because the Approve button in the Staff Registry cannot
     * otherwise be tested: V17 released every stuck account, and an invite now
     * lands APPROVED, so nothing in the product creates a pending row any more.
     * The QA pass recorded the button as untestable for exactly that reason.
     *
     * <p>Only ever moves an account INTO pending, never out of it -- approving
     * is the thing under test, and a hook that could approve would be a hook
     * that bypasses it.
     */
    @PostMapping("/test/staff/{email}/pending")
    @ResponseBody
    public Map<String, Object> makeStaffPending(@PathVariable("email") String email) {
        if (!devMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Test fixtures are disabled in production");
        }
        return userRepository.findByEmail(com.concept.user.User.normaliseEmail(email))
                .map(user -> {
                    user.setApprovalStatus(com.concept.user.User.ApprovalStatus.PENDING);
                    userRepository.save(user);
                    return Map.<String, Object>of("status", "pending", "email", user.getEmail());
                })
                .orElse(Map.of("status", "not_found", "email", email));
    }

    @PostMapping("/test/tenant/{subdomain}/purge")
    @ResponseBody
    public Map<String, Object> purgeTenant(@PathVariable("subdomain") String subdomain) {
        if (!devMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tenant purge is disabled in production");
        }
        return tenantRepositoryForPurge.findBySubdomain(subdomain)
                .map(tenant -> {
                    Map<String, Integer> deleted = tenantPurgeService.purge(tenant.getId());
                    return Map.<String, Object>of("status", "purged", "subdomain", subdomain,
                            "tables", deleted.size(),
                            "rows", deleted.values().stream().mapToInt(Integer::intValue).sum());
                })
                .orElse(Map.of("status", "not_found", "subdomain", subdomain));
    }

    /**
     * Flips a tenant's active flag. Dev-mode only, and it exists so the
     * enforcement in TenantActiveFilter can be tested end to end -- turning a
     * school off in production is a product decision that needs an export and an
     * authorisation story first, not a test hook.
     */
    @PostMapping("/test/tenant/{subdomain}/active/{active}")
    @ResponseBody
    public Map<String, Object> setTenantActive(@PathVariable("subdomain") String subdomain,
                                               @PathVariable("active") boolean active) {
        if (!devMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Disabled in production");
        }
        return tenantRepositoryForPurge.findBySubdomain(subdomain)
                .map(tenant -> {
                    tenant.setActive(active);
                    tenantRepositoryForPurge.save(tenant);
                    return Map.<String, Object>of("status", "updated", "subdomain", subdomain, "active", active);
                })
                .orElse(Map.of("status", "not_found", "subdomain", subdomain));
    }

    @GetMapping("/test/reset")
    @ResponseBody
    @Transactional
    public String testReset() {
        if (!devMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Test reset is disabled in production");
        }
        try {
            UUID arjunId = UUID.fromString("00000000-0000-0000-0000-000000000091");
            StudentMetric metric = studentMetricRepository.findByStudentId(arjunId).orElse(null);

            // Resolve active tenant details from database
            UUID activeTenantId = null;
            UUID activeAcademicYearId = null;
            for (Student s : studentRepository.findAll()) {
                if (s.getTenantId() != null) {
                    activeTenantId = s.getTenantId();
                    activeAcademicYearId = s.getAcademicYearId();
                    break;
                }
            }
            if (activeTenantId == null) {
                activeTenantId = UUID.fromString("00000000-0000-0000-0000-000000000000");
                activeAcademicYearId = UUID.fromString("00000000-0000-0000-0000-111111111111");
            }

            Student student = studentRepository.findById(arjunId).orElse(null);
            if (student == null) {
                student = new Student();
                student.setId(arjunId);
                student.setFirstName("Arjun");
                student.setLastName("Sharma");
                student.setRollNumber("6A-01");
                student.setTenantId(activeTenantId);
                student.setAcademicYearId(activeAcademicYearId);

                ClassSection mockSection = new ClassSection();
                mockSection.setId(UUID.randomUUID());
                mockSection.setGradeName("Grade 6");
                mockSection.setSectionName("A");
                mockSection.setTenantId(activeTenantId);
                mockSection.setAcademicYearId(activeAcademicYearId);
                mockSection.setTeacherId(java.util.UUID.nameUUIDFromBytes("teacher_1".getBytes()));
                student.setClassSection(mockSection);
                studentRepository.saveAndFlush(student);
            } else {
                if (student.getTenantId() == null) {
                    student.setTenantId(activeTenantId);
                    student.setAcademicYearId(activeAcademicYearId);
                    if (student.getClassSection() != null) {
                        student.getClassSection().setTenantId(activeTenantId);
                        student.getClassSection().setAcademicYearId(activeAcademicYearId);
                    }
                    studentRepository.saveAndFlush(student);
                }
            }

            if (metric == null) {
                metric = new StudentMetric();
                metric.setId(UUID.randomUUID());
                metric.setStudent(student);
            }
            metric.setTenantId(activeTenantId);
            metric.setAcademicYearId(activeAcademicYearId);
            metric.setSchoolXp(300);
            metric.setParentXp(100);
            metric.setActiveStreak(5);
            studentMetricRepository.saveAndFlush(metric);

            // Clean up all parent quests and parent rewards to prevent tab leakage
            parentQuestRepository.deleteAllInBatch();
            parentRewardRepository.deleteAllInBatch();
            studentProgressRepository.deleteAllInBatch();
            tenupResultRepository.deleteAllInBatch(); // TenUp chapter-check results go with the progress they completed
            academicSubmissionRepository.deleteAllInBatch();
            videoViewRepository.deleteAllInBatch();
            learningVideoRepository.deleteAllInBatch();
            teacherTaskRepository.deleteAllInBatch();
            // Permissions and start pages are state too: a test that turned a page
            // off for teachers and then failed must not leave it off for the next.
            roleFeatureAccessRepository.deleteAllInBatch();
            userFeatureAccessRepository.deleteAllInBatch();
            nurseryDailyReportRepository.deleteAllInBatch();
            nurseryClassDayRepository.deleteAllInBatch();
            nurseryPickupRepository.deleteAllInBatch();
            nurseryObservationRepository.deleteAllInBatch();
            nurseryTermReportAreaRepository.deleteAllInBatch();
            nurseryTermReportRepository.deleteAllInBatch();
            // Custom roles, members first (they point at the role).
            userSchoolRoleRepository.deleteAllInBatch();
            schoolRoleAccessRepository.deleteAllInBatch();
            schoolRoleRepository.deleteAllInBatch();
            userHomeScreenRepository.deleteAllInBatch();

            // A profile photograph is state, and a reset that leaves it behind makes
            // every test that touches one depend on what ran before it. The photo
            // rows go, and the users' photoUpdatedAt with them -- the flag and the
            // bytes are what the app reads to decide there is a picture, so clearing
            // one without the other leaves a user claiming a photo that is gone.
            userPhotoRepository.deleteAllInBatch();
            for (com.concept.user.User u : userRepository.findAll()) {
                if (u.getPhotoUpdatedAt() != null) {
                    u.setPhotoUpdatedAt(null);
                    userRepository.save(u);
                }
            }

            // Seed a pending parent quest for Arjun Sharma
            ParentQuest quest = new ParentQuest();
            quest.setId(UUID.randomUUID());
            quest.setTenantId(activeTenantId);
            quest.setAcademicYearId(activeAcademicYearId);
            quest.setTaskDescription("Clean your room");
            quest.setXpBounty(50);
            quest.setStatus("PENDING");

            Parent ramesh = parentRepository.findById(UUID.fromString("99999999-9999-9999-9999-999999999991")).orElse(null);
            if (ramesh == null) {
                ramesh = new Parent();
                ramesh.setId(UUID.fromString("99999999-9999-9999-9999-999999999991"));
                ramesh.setTenantId(activeTenantId);
                ramesh.setAcademicYearId(activeAcademicYearId);
                ramesh.setFirstName("Ramesh");
                ramesh.setLastName("Sharma");
                ramesh.setPhoneNumber("+91 99887 76655");
                ramesh.setEmail("ramesh.sharma@example.com");
                parentRepository.saveAndFlush(ramesh);

                if (student != null) {
                    student.getParents().add(ramesh);
                    studentRepository.saveAndFlush(student);
                }
            }
            quest.setParent(ramesh);
            quest.setStudent(student);
            parentQuestRepository.saveAndFlush(quest);

            // One learning video for this pupil's own section.
            //
            // Seeded rather than posted through the API because posting calls
            // YouTube's oEmbed endpoint to check the video exists and can be
            // embedded, and a demo reset that depends on youtube.com being
            // reachable is a demo reset that fails on a train. The API path has its
            // own tests; this is here so a pupil's Videos screen has something on it.
            com.concept.video.data.LearningVideo demoVideo = new com.concept.video.data.LearningVideo();
            demoVideo.setId(UUID.randomUUID());
            demoVideo.setTenantId(activeTenantId);
            demoVideo.setAcademicYearId(activeAcademicYearId);
            demoVideo.setSectionId(student.getClassSection() != null
                    ? student.getClassSection().getId() : null);
            demoVideo.setSubjectCode("SCIENCE");
            demoVideo.setYoutubeId("dQw4w9WgXcQ");
            demoVideo.setTitle("Photosynthesis in 5 minutes");
            demoVideo.setNote("Watch before Friday's class");
            demoVideo.setCreatedByUserId(
                    userRepository.findByEmail("teacher@greenwood.com").map(u -> u.getId()).orElse(null));
            demoVideo.setCreatedAt(java.time.LocalDateTime.now());
            if (demoVideo.getSectionId() != null && demoVideo.getCreatedByUserId() != null) {
                learningVideoRepository.saveAndFlush(demoVideo);
            }

            // Seed 3 demo teacher tasks for standard 6 (assigned to whole class)
            UUID teacherId = java.util.UUID.nameUUIDFromBytes("teacher@greenwood.com".getBytes());

            TeacherTask task1 = new TeacherTask();
            task1.setId(UUID.randomUUID());
            task1.setTitle("Chapter Summary — Food and Health");
            task1.setDescription("Write a 10-line summary of Chapter 7: Food and Health. Include key nutrients and their functions.");
            task1.setSubjectCode("SCIENCE");
            task1.setTaskType(TaskType.HOMEWORK);
            task1.setStandard(6);
            task1.setAssignedToClass(true);
            task1.setCreatedByTeacherId(teacherId);
            task1.setXpReward(75);
            task1.setDueDate(LocalDate.now().plusDays(3));
            task1.setTaskStatus("ACTIVE");
            task1.setCreatedAt(java.time.LocalDateTime.now());
            teacherTaskRepository.saveAndFlush(task1);

            TeacherTask task2 = new TeacherTask();
            task2.setId(UUID.randomUUID());
            task2.setTitle("Reading: The Mughal Empire");
            task2.setDescription("Read Chapter 3 of your Social Science textbook and answer the comprehension questions below.");
            task2.setSubjectCode("SOCIAL_SCIENCE");
            task2.setTaskType(TaskType.READING);
            task2.setStandard(6);
            task2.setAssignedToClass(true);
            task2.setCreatedByTeacherId(teacherId);
            task2.setXpReward(100);
            task2.setDueDate(LocalDate.now().plusDays(5));
            task2.setTaskStatus("ACTIVE");
            task2.setCreatedAt(java.time.LocalDateTime.now());
            task2.setQuestion1("What were the main achievements of Emperor Akbar?");
            task2.setQuestion2("How did the Mughal Empire influence art and architecture in India?");
            task2.setQuestion3("Name three important battles fought during the Mughal period.");
            teacherTaskRepository.saveAndFlush(task2);

            TeacherTask task3 = new TeacherTask();
            task3.setId(UUID.randomUUID());
            task3.setTitle("Grammar Practice — Tenses");
            task3.setDescription("Complete exercises 1–10 on page 45 of your English workbook. Focus on simple past and present perfect tenses.");
            task3.setSubjectCode("ENGLISH");
            task3.setTaskType(TaskType.HOMEWORK);
            task3.setStandard(6);
            task3.setAssignedToClass(true);
            task3.setCreatedByTeacherId(teacherId);
            task3.setXpReward(50);
            task3.setDueDate(LocalDate.now().plusDays(2));
            task3.setTaskStatus("ACTIVE");
            task3.setCreatedAt(java.time.LocalDateTime.now());
            teacherTaskRepository.saveAndFlush(task3);

            // Clean up all fee billing tables and re-initialize for test idempotency
            feeTransactionRepository.deleteAllInBatch();
            feeInvoiceRepository.deleteAllInBatch();
            feeManagementService.initializeInvoices();

            // Reseed a full month of attendance records for Arjun Sharma (June 2026)
            // 18 PRESENT, 2 ABSENT, 2 TARDY across weekdays
            attendanceRepository.deleteAllInBatch();

            java.util.List<Attendance> attendanceList = new java.util.ArrayList<>();

            int[][] attendanceDays = {
                {2026, 6, 1, 0},  // Mon PRESENT
                {2026, 6, 2, 1},  // Tue ABSENT
                {2026, 6, 3, 0},  // Wed PRESENT
                {2026, 6, 4, 0},  // Thu PRESENT
                {2026, 6, 5, 0},  // Fri PRESENT
                {2026, 6, 8, 0},  // Mon PRESENT
                {2026, 6, 9, 0},  // Tue PRESENT
                {2026, 6, 10, 2}, // Wed TARDY
                {2026, 6, 11, 0}, // Thu PRESENT
                {2026, 6, 12, 0}, // Fri PRESENT
                {2026, 6, 15, 0}, // Mon PRESENT
                {2026, 6, 16, 1}, // Tue ABSENT
                {2026, 6, 17, 0}, // Wed PRESENT
                {2026, 6, 18, 0}, // Thu PRESENT
                {2026, 6, 19, 2}, // Fri TARDY
                {2026, 6, 20, 0}, // Mon PRESENT
            };
            AttendanceStatus[] statuses = { AttendanceStatus.PRESENT, AttendanceStatus.ABSENT, AttendanceStatus.TARDY };
            for (int[] day : attendanceDays) {
                Attendance att = new Attendance();
                att.setId(UUID.randomUUID());
                att.setTenantId(activeTenantId);
                att.setAcademicYearId(activeAcademicYearId);
                att.setStudent(student);
                att.setClassSection(student.getClassSection());
                att.setAttendanceDate(LocalDate.of(day[0], day[1], day[2]));
                att.setStatus(statuses[day[3]]);
                attendanceList.add(att);
            }
            attendanceRepository.saveAllAndFlush(attendanceList);

            // ── Ensure pilot SubjectAssignment exists (idempotent) ──────────────
            // This replaces the now-secured /api/admin/assignments/seed endpoint for tests.
            // The "Admin can remove an assignment" test deletes this row; re-seeding it here
            // guarantees a clean, consistent state before every test that depends on it.
            try {
                final String PILOT_TEACHER_EMAIL = "teacher@greenwood.com";
                final UUID   PILOT_SECTION_ID    = UUID.fromString("66666666-6666-6666-6666-666666666666");

                com.concept.user.User pilotTeacher = userRepository.findByEmail(PILOT_TEACHER_EMAIL).orElse(null);
                ClassSection pilotSection = classSectionRepository.findById(PILOT_SECTION_ID).orElse(null);

                if (pilotTeacher != null && pilotSection != null) {
                    boolean hasHomeClassAssignment = subjectAssignmentRepository.findByTeacher(pilotTeacher)
                        .stream()
                        .anyMatch(a -> a.getClassSection().getId().equals(PILOT_SECTION_ID) && a.isHomeClass());
                    if (!hasHomeClassAssignment) {
                        // The tenant id is required, not optional: assignSubject resolves the
                        // teacher with findByIdAndTenantId, which fails closed on a null tenant.
                        // Passing null here silently seeded nothing and left the pilot teacher
                        // with zero classes, failing every downstream assignment test.
                        subjectAssignmentService.assignSubject(
                                pilotTeacher.getId(), PILOT_SECTION_ID, "Mathematics", true, activeTenantId);
                        System.err.println("--- TEST RESET: pilot SubjectAssignment seeded ---");
                    } else {
                        System.err.println("--- TEST RESET: pilot SubjectAssignment already present ---");
                    }
                } else {
                    System.err.println("--- TEST RESET: pilot teacher or section not found — skipping assignment seed ---");
                }
            } catch (Exception assignEx) {
                System.err.println("--- TEST RESET: assignment seed failed: " + assignEx.getMessage() + " ---");
            }

            try {
                User pilotTeacher = userRepository.findByEmail("teacher@greenwood.com").orElse(null);
                if (pilotTeacher != null) {
                    List<Notification> existingNotifs = notificationRepository.findByRecipientIdOrderByCreatedAtDesc(pilotTeacher.getId());

                    // Read-state is state, and this reset used to leave it behind.
                    //
                    // The seed below only runs when there are no notifications at all,
                    // and nothing here deletes them -- so the first test to tap one
                    // marked it read for every test that followed, and the one
                    // asserting an unread strip failed depending on what had run
                    // before it. It passed on a fresh database and failed on the
                    // second run against the same one, which is the most expensive
                    // kind of flake to chase.
                    //
                    // Marking them unread rather than deleting and re-seeding keeps
                    // the ids stable, which anything holding a deep link to one will
                    // thank us for.
                    for (Notification existing : existingNotifs) {
                        if (existing.isRead()) {
                            existing.setRead(false);
                            notificationRepository.save(existing);
                        }
                    }

                    if (existingNotifs.isEmpty()) {
                        String[][] notifs = {
                            {"Attendance Reminder", "You have 2 classes pending attendance today.", "ATTENDANCE"},
                            {"New Task Submitted", "Arjun Sharma submitted Grammar Practice — Tenses.", "TASK"},
                            {"School Announcement", "Staff meeting scheduled for Friday 3 PM.", "ANNOUNCEMENT"}
                        };
                        for (String[] n : notifs) {
                            Notification notif = new Notification();
                            notif.setId(UUID.randomUUID());
                            notif.setTenantId(pilotTeacher.getTenantId());
                            notif.setAcademicYearId(pilotTeacher.getAcademicYearId());
                            notif.setRecipientId(pilotTeacher.getId());
                            notif.setRecipientRole("TEACHER");
                            notif.setTitle(n[0]);
                            notif.setBody(n[1]);
                            notif.setType(n[2]);
                            notificationRepository.save(notif);
                        }
                    }
                }
            } catch (Exception notifEx) {
                System.err.println("--- TEST RESET: notification seed failed: " + notifEx.getMessage() + " ---");
            }

            System.err.println("--- TEST RESET COMPLETED: 3 tasks seeded, full attendance month seeded ---");
            // The wipes above take out every screen's content and put back only
            // Arjun's June 2026 attendance, so a Playwright run left the demo
            // database emptier than it found it -- timetable, marks, news and
            // the other students' registers gone until the next restart. The
            // seeder's markers make this a no-op for whatever survived.
            String reseeded = screenContentSeeder != null
                    ? screenContentSeeder.seedAll()
                    : "seeder unavailable";

            return "OK (screen content: " + reseeded + ")";
        } catch (Exception e) {
            e.printStackTrace();
            java.io.StringWriter sw = new java.io.StringWriter();
            e.printStackTrace(new java.io.PrintWriter(sw));
            return "ERROR: " + e.getMessage() + "\n" + sw.toString();
        }
    }
}
