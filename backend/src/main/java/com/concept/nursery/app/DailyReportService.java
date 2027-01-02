package com.concept.nursery.app;

import com.concept.assignment.data.SubjectAssignment;
import com.concept.assignment.data.SubjectAssignmentRepository;
import com.concept.common.AuditLogService;
import com.concept.notification.app.NotificationPublisher;
import com.concept.nursery.data.ClassDay;
import com.concept.nursery.data.ClassDayRepository;
import com.concept.nursery.data.DailyReport;
import com.concept.nursery.data.DailyReportRepository;
import com.concept.nursery.domain.DailyEntry;
import com.concept.nursery.domain.EarlyYears;
import com.concept.nursery.domain.Eaten;
import com.concept.nursery.domain.Meal;
import com.concept.nursery.domain.Mood;
import com.concept.nursery.domain.ReportDates;
import com.concept.nursery.domain.SendRequest;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.CurrentUserService;
import com.concept.user.User;
import com.concept.user.UserRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The nursery daily report: a teacher records each child's day, and sends it
 * to the parents when the day is done.
 *
 * <p>Drafts are private to the school. A parent sees a child's day only once
 * it has been sent, and is told when it arrives. A report changed after it was
 * sent stays sent -- the parent sees the corrected version -- without a second
 * notification for every typo fixed.
 */
@Service
public class DailyReportService {

    /** How far back a parent's list goes. */
    public static final int PARENT_DAYS = 14;

    public record ClassOption(UUID id, String label) {
    }

    /** One child's line on the teacher's sheet. */
    public record ChildRow(UUID studentId, String name, String mood, Map<String, String> meals, boolean noNap,
                           String napFrom, String napTo, Integer toiletVisits, List<String> requests, String note,
                           boolean sent) {
    }

    public record Sheet(UUID classId, String classLabel, LocalDate date, String activities, List<ClassOption> classes,
                        List<ChildRow> children, boolean canChangeDate) {
    }

    public record SaveResult(int saved, int sentNow) {
    }

    /** A sent report, as a parent reads it. Labels, not codes: the app shows them as they are. */
    public record ParentReport(LocalDate date, String mood, List<Map<String, String>> meals, String nap,
                               Integer toiletVisits, List<String> requests, String note, String activities) {
    }

    public record ParentView(boolean available, String childName, ParentReport report, List<LocalDate> days) {
    }

    private final DailyReportRepository reports;
    private final ClassDayRepository classDays;
    private final StudentRepository students;
    private final ClassSectionRepository sections;
    private final SubjectAssignmentRepository assignments;
    private final TenantRepository tenants;
    private final CurrentUserService currentUsers;
    private final NotificationPublisher notifications;
    private final AuditLogService audit;
    private final Clock clock;

    @Autowired
    public DailyReportService(DailyReportRepository reports, ClassDayRepository classDays, StudentRepository students,
                              ClassSectionRepository sections, SubjectAssignmentRepository assignments,
                              TenantRepository tenants, CurrentUserService currentUsers,
                              NotificationPublisher notifications, AuditLogService audit) {
        this(reports, classDays, students, sections, assignments, tenants, currentUsers, notifications, audit,
                Clock.systemDefaultZone());
    }

    DailyReportService(DailyReportRepository reports, ClassDayRepository classDays, StudentRepository students,
                       ClassSectionRepository sections, SubjectAssignmentRepository assignments,
                       TenantRepository tenants, CurrentUserService currentUsers,
                       NotificationPublisher notifications, AuditLogService audit, Clock clock) {
        this.reports = reports;
        this.classDays = classDays;
        this.students = students;
        this.sections = sections;
        this.assignments = assignments;
        this.tenants = tenants;
        this.currentUsers = currentUsers;
        this.notifications = notifications;
        this.audit = audit;
        this.clock = clock;
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    // ─── Teacher ──────────────────────────────────────────────────────────

    /** The sheet for one class and day. Defaults: the caller's first early-years class, today. */
    @Transactional(readOnly = true)
    public Sheet sheet(Authentication authentication, UUID classId, LocalDate date) {
        User caller = currentUsers.getCurrentUser(authentication).orElseThrow(() -> new AccessDeniedException("Sign in."));
        LocalDate day = date == null ? today() : date;
        ReportDates.check(day, today());
        List<ClassSection> mine = classesFor(caller);
        List<ClassOption> options = mine.stream().map(c -> new ClassOption(c.getId(), label(c))).toList();
        ClassSection selected = classId == null
                ? mine.stream().findFirst().orElse(null)
                : mine.stream().filter(c -> c.getId().equals(classId)).findFirst().orElse(null);
        if (selected == null) {
            return new Sheet(null, null, day, null, options, List.of(), true);
        }
        List<Student> children = roster(selected);
        Map<UUID, DailyReport> byChild = reports.findByTenantIdAndReportDateAndStudentIdIn(caller.getTenantId(), day,
                        children.stream().map(Student::getId).toList())
                .stream().collect(Collectors.toMap(DailyReport::getStudentId, Function.identity()));
        List<ChildRow> rows = new ArrayList<>();
        for (Student s : children) {
            DailyReport r = byChild.get(s.getId());
            rows.add(r == null
                    ? new ChildRow(s.getId(), name(s), null, Map.of(), false, null, null, null, List.of(), null, false)
                    : new ChildRow(s.getId(), name(s), r.getMood(), mealsOf(r), r.isNoNap(),
                            r.getNapFrom() == null ? null : r.getNapFrom().toString(),
                            r.getNapTo() == null ? null : r.getNapTo().toString(),
                            r.getToiletVisits(), splitRequests(r.getRequests()), r.getNote(), r.getSentAt() != null));
        }
        String activities = classDays.findByTenantIdAndClassSectionIdAndReportDate(caller.getTenantId(),
                selected.getId(), day).map(ClassDay::getActivities).orElse(null);
        return new Sheet(selected.getId(), label(selected), day, activities, options, List.copyOf(rows), true);
    }

    /**
     * Saves a class's sheet, and with {@code send}, sends every report that has
     * something in it and has not gone out yet.
     *
     * @param entries each child's day, by student id; a child missing here is left as it was
     */
    @Transactional
    public SaveResult save(Authentication authentication, UUID classId, LocalDate date, String activities,
                           Map<UUID, DailyEntry> entries, boolean send) {
        User caller = currentUsers.getCurrentUser(authentication).orElseThrow(() -> new AccessDeniedException("Sign in."));
        ReportDates.check(date, today());
        ClassSection section = classesFor(caller).stream().filter(c -> c.getId().equals(classId)).findFirst()
                .orElseThrow(() -> new AccessDeniedException("You can only write reports for your own nursery classes."));
        Map<UUID, Student> children = roster(section).stream()
                .collect(Collectors.toMap(Student::getId, Function.identity(), (a, b) -> a, LinkedHashMap::new));
        for (UUID id : entries.keySet()) {
            if (!children.containsKey(id)) {
                throw new AccessDeniedException("That child is not in " + label(section) + ".");
            }
        }
        Instant now = clock.instant();
        UUID tenantId = caller.getTenantId();

        String cleanedActivities = activities == null ? null : activities.trim();
        if (cleanedActivities != null && cleanedActivities.length() > 1000) {
            throw new IllegalArgumentException("Keep what the class did under 1000 characters.");
        }
        ClassDay classDay = classDays.findByTenantIdAndClassSectionIdAndReportDate(tenantId, section.getId(), date)
                .orElseGet(() -> new ClassDay(tenantId, section.getId(), date));
        classDay.write(cleanedActivities == null || cleanedActivities.isEmpty() ? null : cleanedActivities, now,
                caller.getId());
        classDays.save(classDay);

        Map<UUID, DailyReport> existing = reports.findByTenantIdAndReportDateAndStudentIdIn(tenantId, date,
                        children.keySet())
                .stream().collect(Collectors.toMap(DailyReport::getStudentId, Function.identity()));
        int saved = 0;
        for (Map.Entry<UUID, DailyEntry> e : entries.entrySet()) {
            DailyEntry entry = e.getValue();
            DailyReport report = existing.get(e.getKey());
            if (report == null && entry.isEmpty()) {
                continue;
            }
            if (report == null) {
                report = new DailyReport(tenantId, e.getKey(), date);
                existing.put(e.getKey(), report);
            }
            report.write(name(entry.mood()), name(entry.meals().get(Meal.MORNING_SNACK)),
                    name(entry.meals().get(Meal.LUNCH)), name(entry.meals().get(Meal.AFTERNOON_SNACK)),
                    entry.noNap(), entry.napFrom(), entry.napTo(), entry.toiletVisits(),
                    joinRequests(entry.requests()), entry.note(), now, caller.getId());
            reports.save(report);
            saved++;
        }

        int sentNow = 0;
        if (send) {
            List<Student> notified = new ArrayList<>();
            for (DailyReport report : existing.values()) {
                if (report.getSentAt() == null && !toEntry(report).isEmpty()) {
                    report.markSent(now);
                    reports.save(report);
                    notified.add(children.get(report.getStudentId()));
                    sentNow++;
                }
            }
            if (sentNow == 0 && existing.values().stream().noneMatch(r -> r.getSentAt() != null)) {
                throw new IllegalArgumentException("Nothing to send yet: fill in at least one child's day.");
            }
            notifications.dailyReportSent(notified.stream().filter(Objects::nonNull).toList(), tenantId,
                    caller.getAcademicYearId(), date);
            if (sentNow > 0) {
                audit.log(authentication, "DAILY_REPORT_SENT", "ClassSection", section.getId(),
                        label(section) + ", " + date + ": " + sentNow + " report" + (sentNow == 1 ? "" : "s"));
            }
        }
        return new SaveResult(saved, sentNow);
    }

    /** The early-years classes this person may write reports for. */
    @Transactional(readOnly = true)
    public List<ClassSection> classesFor(User caller) {
        UUID tenantId = caller.getTenantId();
        String type = schoolType(tenantId);
        if (!EarlyYears.schoolHasEarlyYears(type)) {
            return List.of();
        }
        List<ClassSection> all = sections.findByTenantId(tenantId).stream()
                .filter(c -> EarlyYears.covers(type, c.getGradeName()))
                .toList();
        if (caller.getRole() == UserRole.ADMIN || caller.getRole() == UserRole.PRINCIPAL) {
            return sorted(all);
        }
        Set<UUID> assigned = assignments.findByTeacher(caller).stream()
                .map(SubjectAssignment::getClassSection)
                .filter(Objects::nonNull)
                .map(ClassSection::getId)
                .collect(Collectors.toSet());
        return sorted(all.stream().filter(c -> assigned.contains(c.getId()) || caller.getId().equals(c.getTeacherId()))
                .toList());
    }

    // ─── Parent ───────────────────────────────────────────────────────────

    /** A parent's view of one child's day: the sent report for that date, and the days that have one. */
    @Transactional(readOnly = true)
    public ParentView forParent(Authentication authentication, UUID studentId, LocalDate date) {
        Parent parent = currentUsers.getCurrentParent(authentication)
                .orElseThrow(() -> new AccessDeniedException("Parents only."));
        List<Student> children = students.findByParentsContaining(parent);
        Student child = children.stream().filter(s -> studentId != null && s.getId().equals(studentId)).findFirst()
                .orElse(children.stream().filter(s -> isEarlyYears(s)).findFirst().orElse(null));
        if (child == null || !isEarlyYears(child)) {
            return new ParentView(false, child == null ? null : child.getFirstName(), null, List.of());
        }
        List<DailyReport> sent = reports
                .findByTenantIdAndStudentIdAndReportDateGreaterThanEqualAndSentAtIsNotNullOrderByReportDateDesc(
                        child.getTenantId(), child.getId(), today().minusDays(PARENT_DAYS));
        List<LocalDate> days = sent.stream().map(DailyReport::getReportDate).toList();
        DailyReport chosen = date == null
                ? sent.stream().findFirst().orElse(null)
                : sent.stream().filter(r -> r.getReportDate().equals(date)).findFirst().orElse(null);
        ParentReport report = chosen == null ? null : toParent(chosen, child);
        return new ParentView(true, child.getFirstName(), report, days);
    }

    /** Whether any of this parent's children is in an early-years class: the app shows "Daily report" if so. */
    @Transactional(readOnly = true)
    public boolean parentHasEarlyYearsChild(Parent parent) {
        return parent != null && students.findByParentsContaining(parent).stream().anyMatch(this::isEarlyYears);
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    private ParentReport toParent(DailyReport r, Student child) {
        DailyEntry e = toEntry(r);
        List<Map<String, String>> meals = new ArrayList<>();
        for (Meal meal : Meal.values()) {
            Eaten eaten = e.meals().get(meal);
            if (eaten != null) {
                meals.add(Map.of("meal", meal.label(), "eaten", eaten.label(), "code", eaten.name()));
            }
        }
        String nap = e.noNap() ? "Didn't nap"
                : e.napFrom() == null ? null
                : e.napFrom() + " to " + e.napTo() + " (" + e.napLength() + ")";
        String activities = child.getClassSection() == null ? null
                : classDays.findByTenantIdAndClassSectionIdAndReportDate(r.getTenantId(),
                        child.getClassSection().getId(), r.getReportDate()).map(ClassDay::getActivities).orElse(null);
        return new ParentReport(r.getReportDate(), e.mood() == null ? null : e.mood().label(), meals, nap,
                e.toiletVisits(), e.requests().stream().map(SendRequest::label).toList(), e.note(), activities);
    }

    static DailyEntry toEntry(DailyReport r) {
        Map<Meal, Eaten> meals = new EnumMap<>(Meal.class);
        parse(Eaten.class, r.getMorningSnack()).ifPresent(v -> meals.put(Meal.MORNING_SNACK, v));
        parse(Eaten.class, r.getLunch()).ifPresent(v -> meals.put(Meal.LUNCH, v));
        parse(Eaten.class, r.getAfternoonSnack()).ifPresent(v -> meals.put(Meal.AFTERNOON_SNACK, v));
        Set<SendRequest> requests = EnumSet.noneOf(SendRequest.class);
        splitRequests(r.getRequests()).forEach(code -> parse(SendRequest.class, code).ifPresent(requests::add));
        return new DailyEntry(parse(Mood.class, r.getMood()).orElse(null), meals, r.isNoNap(),
                r.getNapFrom(), r.getNapTo(), r.getToiletVisits(), requests, r.getNote());
    }

    private static Map<String, String> mealsOf(DailyReport r) {
        Map<String, String> m = new LinkedHashMap<>();
        if (r.getMorningSnack() != null) m.put(Meal.MORNING_SNACK.name(), r.getMorningSnack());
        if (r.getLunch() != null) m.put(Meal.LUNCH.name(), r.getLunch());
        if (r.getAfternoonSnack() != null) m.put(Meal.AFTERNOON_SNACK.name(), r.getAfternoonSnack());
        return m;
    }

    private boolean isEarlyYears(Student s) {
        return s.getClassSection() != null
                && EarlyYears.covers(schoolType(s.getTenantId()), s.getClassSection().getGradeName());
    }

    private String schoolType(UUID tenantId) {
        return tenantId == null ? null
                : tenants.findById(tenantId).map(Tenant::getSchoolType).map(Enum::name).orElse(null);
    }

    private List<Student> roster(ClassSection section) {
        List<Student> list = new ArrayList<>(students.findByClassSectionId(section.getId()));
        list.sort(Comparator.comparing((Student s) -> String.valueOf(s.getFirstName()).toLowerCase())
                .thenComparing(s -> String.valueOf(s.getLastName()).toLowerCase()));
        return list;
    }

    private static List<ClassSection> sorted(List<ClassSection> list) {
        return list.stream().sorted(Comparator.comparing(DailyReportService::label)).toList();
    }

    static String label(ClassSection c) {
        String section = c.getSectionName();
        return c.getGradeName() + (section == null || section.isBlank() ? "" : " " + section);
    }

    private static String name(Student s) {
        return ((s.getFirstName() == null ? "" : s.getFirstName()) + " "
                + (s.getLastName() == null ? "" : s.getLastName())).trim();
    }

    private static String name(Enum<?> e) {
        return e == null ? null : e.name();
    }

    private static String joinRequests(Set<SendRequest> requests) {
        return requests.isEmpty() ? null : requests.stream().map(Enum::name).collect(Collectors.joining(","));
    }

    private static List<String> splitRequests(String stored) {
        return stored == null || stored.isBlank() ? List.of() : Arrays.stream(stored.split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
    }

    private static <E extends Enum<E>> Optional<E> parse(Class<E> type, String name) {
        if (name == null) {
            return Optional.empty();
        }
        try {
            return Optional.of(Enum.valueOf(type, name));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
