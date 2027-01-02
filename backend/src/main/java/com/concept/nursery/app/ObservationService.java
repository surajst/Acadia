package com.concept.nursery.app;

import com.concept.common.AuditLogService;
import com.concept.media.ImagePipeline;
import com.concept.media.MediaKeys;
import com.concept.media.MediaStore;
import com.concept.media.UnavailableMediaStore;
import com.concept.notification.app.NotificationPublisher;
import com.concept.nursery.data.Observation;
import com.concept.nursery.data.ObservationRepository;
import com.concept.nursery.data.TermReport;
import com.concept.nursery.data.TermReportArea;
import com.concept.nursery.data.TermReportAreaRepository;
import com.concept.nursery.data.TermReportRepository;
import com.concept.nursery.domain.DevelopmentArea;
import com.concept.nursery.domain.ObservationRules;
import com.concept.nursery.domain.Progress;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.user.CurrentUserService;
import com.concept.user.User;
import com.concept.user.UserRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Progress by observation: teachers note what they see a child do, against the
 * NCF Foundational Stage development areas, and each term turn the notes into
 * a report for the parents.
 *
 * <p>An observation shared with parents appears in their app as it is written.
 * One kept back -- a teacher's working note -- still counts towards the report.
 * A photo is stored only with the parents' photo consent, and read only through
 * a short-lived link.
 */
@Service
public class ObservationService {

    static final Duration LINK_LIFETIME = Duration.ofMinutes(15);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    public record AreaOption(String key, String label, String shortLabel) {
    }

    public record ChildCoverage(UUID studentId, String name, Map<String, Integer> byArea, int total) {
    }

    public record ObservationRow(UUID id, String date, String areaKey, String area, String note, String thumbUrl,
                                 String photoUrl, boolean shared, boolean canDelete) {
    }

    public record ReportRow(UUID id, String title, String period, boolean published) {
    }

    public record Journal(UUID classId, String classLabel, List<DailyReportService.ClassOption> classes,
                          List<AreaOption> areas, List<ChildCoverage> children, UUID studentId, String childName,
                          boolean photoConsent, List<ObservationRow> observations, List<ReportRow> reports) {
    }

    public record AreaLine(String key, String label, String progress, String progressLabel, String comment,
                           List<ObservationRow> evidence) {
    }

    public record ReportSheet(UUID id, UUID studentId, String childName, String title, String period, boolean published,
                              String overallComment, List<AreaLine> areas) {
    }

    /** What a save did: published now, or saved with what still stops it being published. */
    public record SaveOutcome(boolean publishedNow, String stillMissing) {
    }

    public record ParentJourney(boolean available, String childName, List<ObservationRow> observations,
                                List<ReportRow> reports) {
    }

    private final ObservationRepository observations;
    private final TermReportRepository reports;
    private final TermReportAreaRepository reportAreas;
    private final StudentRepository students;
    private final NurseryClasses nurseryClasses;
    private final CurrentUserService currentUsers;
    private final MediaStore media;
    private final NotificationPublisher notifications;
    private final AuditLogService audit;
    private final TransactionTemplate transactions;
    private final Clock clock;

    @Autowired
    public ObservationService(ObservationRepository observations, TermReportRepository reports,
                              TermReportAreaRepository reportAreas, StudentRepository students,
                              NurseryClasses nurseryClasses, CurrentUserService currentUsers, MediaStore media,
                              NotificationPublisher notifications, AuditLogService audit,
                              TransactionTemplate transactions) {
        this(observations, reports, reportAreas, students, nurseryClasses, currentUsers, media, notifications, audit,
                transactions, Clock.systemDefaultZone());
    }

    ObservationService(ObservationRepository observations, TermReportRepository reports,
                       TermReportAreaRepository reportAreas, StudentRepository students, NurseryClasses nurseryClasses,
                       CurrentUserService currentUsers, MediaStore media, NotificationPublisher notifications,
                       AuditLogService audit, TransactionTemplate transactions, Clock clock) {
        this.observations = observations;
        this.reports = reports;
        this.reportAreas = reportAreas;
        this.students = students;
        this.nurseryClasses = nurseryClasses;
        this.currentUsers = currentUsers;
        this.media = media;
        this.notifications = notifications;
        this.audit = audit;
        this.transactions = transactions;
        this.clock = clock;
    }

    public LocalDate today() {
        return LocalDate.now(clock);
    }

    public static List<AreaOption> areas() {
        return java.util.Arrays.stream(DevelopmentArea.values()).map(a -> new AreaOption(a.name(), a.label(), a.shortLabel())).toList();
    }

    // ─── Staff: observations ──────────────────────────────────────────────

    /** A class's observation coverage, and one child's observations and reports. */
    @Transactional(readOnly = true)
    public Journal journal(Authentication authentication, UUID classId, UUID studentId) {
        User caller = caller(authentication);
        List<ClassSection> mine = nurseryClasses.classesFor(caller);
        List<DailyReportService.ClassOption> options = mine.stream()
                .map(c -> new DailyReportService.ClassOption(c.getId(), NurseryClasses.label(c))).toList();
        ClassSection selected = classId == null ? mine.stream().findFirst().orElse(null)
                : mine.stream().filter(c -> c.getId().equals(classId)).findFirst().orElse(null);
        if (selected == null) {
            return new Journal(null, null, options, areas(), List.of(), null, null, false, List.of(), List.of());
        }
        List<Student> roster = nurseryClasses.roster(selected);
        Map<UUID, List<Observation>> byChild = observations.findByTenantIdAndStudentIdIn(caller.getTenantId(),
                        roster.stream().map(Student::getId).toList())
                .stream().collect(Collectors.groupingBy(Observation::getStudentId));
        List<ChildCoverage> coverage = new ArrayList<>();
        for (Student s : roster) {
            Map<String, Integer> counts = new java.util.LinkedHashMap<>();
            for (DevelopmentArea a : DevelopmentArea.values()) {
                counts.put(a.name(), 0);
            }
            List<Observation> theirs = byChild.getOrDefault(s.getId(), List.of());
            theirs.forEach(o -> counts.merge(o.getArea(), 1, Integer::sum));
            coverage.add(new ChildCoverage(s.getId(), name(s), counts, theirs.size()));
        }
        Student child = studentId == null ? null
                : roster.stream().filter(s -> s.getId().equals(studentId)).findFirst().orElse(null);
        if (child == null) {
            return new Journal(selected.getId(), NurseryClasses.label(selected), options, areas(),
                    List.copyOf(coverage), null, null, false, List.of(), List.of());
        }
        List<ObservationRow> rows = observations
                .findByTenantIdAndStudentIdOrderByObservedOnDescCreatedAtDesc(caller.getTenantId(), child.getId())
                .stream().map(o -> row(o, caller)).toList();
        return new Journal(selected.getId(), NurseryClasses.label(selected), options, areas(), List.copyOf(coverage),
                child.getId(), name(child), child.isPhotoConsent(), rows, reportRows(child, false));
    }

    /**
     * Records an observation. A photo is resized and stored before the row is
     * written, and removed again if the row cannot be -- the same order the
     * gallery uses, so a failure leaves nothing behind.
     */
    public UUID add(Authentication authentication, UUID studentId, String areaName, LocalDate observedOn, String note,
                    byte[] photo, boolean shared) {
        record Target(User caller, Student child, DevelopmentArea area, String note) {
        }
        Target t = transactions.execute(status -> {
            User caller = caller(authentication);
            Student child = child(caller, studentId);
            DevelopmentArea area = DevelopmentArea.fromName(areaName)
                    .orElseThrow(() -> new IllegalArgumentException("Choose a development area."));
            String cleaned = ObservationRules.checkObservation(note, observedOn, today());
            if (photo != null && photo.length > 0) {
                ObservationRules.checkPhotoConsent(child.isPhotoConsent(), child.getFirstName());
            }
            return new Target(caller, child, area, cleaned);
        });
        UUID id = UUID.randomUUID();
        String displayKey = null;
        String thumbKey = null;
        if (photo != null && photo.length > 0) {
            if (!media.available()) {
                throw new IllegalArgumentException(UnavailableMediaStore.NOT_SET_UP);
            }
            if (photo.length > ImagePipeline.MAX_UPLOAD_BYTES) {
                throw new IllegalArgumentException("That photo is too large. Try one under 12 MB.");
            }
            ImagePipeline.Gallery images;
            try {
                images = ImagePipeline.renderForGallery(photo);
            } catch (IOException e) {
                throw new IllegalArgumentException(ImagePipeline.BUSY.equals(e.getMessage())
                        ? e.getMessage() : ImagePipeline.NOT_A_PHOTO);
            }
            displayKey = MediaKeys.observationDisplay(t.caller().getTenantId(), id);
            thumbKey = MediaKeys.observationThumb(t.caller().getTenantId(), id);
            media.put(displayKey, images.display().bytes(), "image/jpeg");
            media.put(thumbKey, images.thumb().bytes(), "image/jpeg");
        }
        String dk = displayKey;
        String tk = thumbKey;
        try {
            transactions.executeWithoutResult(status -> observations.save(new Observation(id,
                    t.caller().getTenantId(), t.child().getId(), t.area().name(), observedOn, t.note(), dk, tk, shared,
                    t.caller().getId(), clock.instant())));
        } catch (RuntimeException e) {
            deleteQuietly(dk);
            deleteQuietly(tk);
            throw e;
        }
        return id;
    }

    /** Deletes an observation: its author, or an admin. Its photo goes with it. */
    @Transactional
    public void delete(Authentication authentication, UUID observationId) {
        User caller = caller(authentication);
        Observation o = observations.findByIdAndTenantId(observationId, caller.getTenantId())
                .orElseThrow(() -> new IllegalArgumentException("That observation isn't there any more."));
        child(caller, o.getStudentId());
        if (!canDelete(o, caller)) {
            throw new AccessDeniedException("Only the teacher who wrote it, or an admin, can delete an observation.");
        }
        observations.delete(o);
        deleteQuietly(o.getPhotoDisplayKey());
        deleteQuietly(o.getPhotoThumbKey());
    }

    // ─── Staff: term reports ──────────────────────────────────────────────

    @Transactional
    public UUID createReport(Authentication authentication, UUID studentId, String title, LocalDate from,
                             LocalDate to) {
        User caller = caller(authentication);
        Student child = child(caller, studentId);
        String cleaned = ObservationRules.checkTerm(title, from, to);
        if (reports.existsByTenantIdAndStudentIdAndTitleIgnoreCase(caller.getTenantId(), child.getId(), cleaned)) {
            throw new IllegalArgumentException(child.getFirstName() + " already has a report called " + cleaned + ".");
        }
        TermReport report = reports.save(new TermReport(caller.getTenantId(), child.getId(), cleaned, from, to,
                clock.instant(), caller.getId()));
        return report.getId();
    }

    @Transactional(readOnly = true)
    public ReportSheet reportSheet(Authentication authentication, UUID reportId) {
        User caller = caller(authentication);
        TermReport report = report(caller, reportId);
        Student child = child(caller, report.getStudentId());
        return sheet(report, child, caller);
    }

    /**
     * Saves a report, and with {@code publish}, sends it to the parents. A
     * published report can still be corrected; the parents are told only once.
     * Asked to publish before every area is done, it still saves what the
     * teacher chose -- losing it would be worse than the refusal -- and says
     * what is missing.
     */
    @Transactional
    public SaveOutcome saveReport(Authentication authentication, UUID reportId, Map<String, String> levels,
                              Map<String, String> comments, String overall, boolean publish) {
        User caller = caller(authentication);
        TermReport report = report(caller, reportId);
        Student child = child(caller, report.getStudentId());
        Map<DevelopmentArea, Progress> chosen = new EnumMap<>(DevelopmentArea.class);
        for (DevelopmentArea a : DevelopmentArea.values()) {
            Progress.fromName(levels.get(a.name())).ifPresent(p -> chosen.put(a, p));
        }
        String cleanedOverall = overall == null || overall.isBlank() ? null : overall.trim();
        if (cleanedOverall != null && cleanedOverall.length() > ObservationRules.MAX_OVERALL) {
            throw new IllegalArgumentException("Keep the overall comment under " + ObservationRules.MAX_OVERALL
                    + " characters.");
        }
        for (DevelopmentArea a : DevelopmentArea.values()) {
            String c = comments.get(a.name());
            if (c != null && c.trim().length() > ObservationRules.MAX_AREA_COMMENT) {
                throw new IllegalArgumentException("Keep each area's comment under "
                        + ObservationRules.MAX_AREA_COMMENT + " characters.");
            }
        }
        String stillMissing = null;
        if (publish) {
            try {
                ObservationRules.checkPublishable(chosen);
            } catch (IllegalArgumentException e) {
                stillMissing = e.getMessage();
            }
        }
        reportAreas.deleteByReportId(report.getId());
        reportAreas.flush();
        for (DevelopmentArea a : DevelopmentArea.values()) {
            String c = comments.get(a.name());
            Progress p = chosen.get(a);
            String comment = c == null || c.isBlank() ? null : c.trim();
            if (p != null || comment != null) {
                reportAreas.save(new TermReportArea(report.getId(), a.name(), p == null ? null : p.name(), comment));
            }
        }
        report.write(cleanedOverall, clock.instant(), caller.getId());
        boolean publishedNow = false;
        if (publish && stillMissing == null && report.getPublishedAt() == null) {
            report.publish(clock.instant());
            publishedNow = true;
            notifications.progressReportPublished(child, caller.getTenantId(), caller.getAcademicYearId(),
                    report.getId(), report.getTitle());
            audit.log(authentication, "PROGRESS_REPORT_PUBLISHED", "Student", child.getId(),
                    name(child) + ": " + report.getTitle());
        }
        reports.save(report);
        return new SaveOutcome(publishedNow, stillMissing);
    }

    // ─── Parent ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public ParentJourney journeyForParent(Authentication authentication, UUID studentId) {
        Student child = parentsChild(authentication, studentId).orElse(null);
        if (child == null) {
            return new ParentJourney(false, null, List.of(), List.of());
        }
        List<ObservationRow> rows = observations
                .findByTenantIdAndStudentIdOrderByObservedOnDescCreatedAtDesc(child.getTenantId(), child.getId())
                .stream().filter(Observation::isSharedWithParents).map(o -> row(o, null)).toList();
        return new ParentJourney(true, child.getFirstName(), rows, reportRows(child, true));
    }

    @Transactional(readOnly = true)
    public ReportSheet reportForParent(Authentication authentication, UUID reportId) {
        Parent parent = currentUsers.getCurrentParent(authentication)
                .orElseThrow(() -> new AccessDeniedException("Parents only."));
        List<Student> children = students.findByParentsContaining(parent);
        TermReport report = reports.findByIdAndTenantId(reportId, parent.getTenantId())
                .filter(r -> r.getPublishedAt() != null)
                .orElseThrow(() -> new AccessDeniedException("That report isn't available."));
        Student child = children.stream().filter(s -> s.getId().equals(report.getStudentId())).findFirst()
                .orElseThrow(() -> new AccessDeniedException("That report isn't available."));
        ReportSheet full = sheet(report, child, null);
        // A parent reads the report, not the teacher's working notes behind it.
        List<AreaLine> areas = full.areas().stream()
                .map(a -> new AreaLine(a.key(), a.label(), a.progress(), a.progressLabel(), a.comment(),
                        a.evidence().stream().filter(ObservationRow::shared).toList()))
                .toList();
        return new ReportSheet(full.id(), full.studentId(), full.childName(), full.title(), full.period(), true,
                full.overallComment(), areas);
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    private ReportSheet sheet(TermReport report, Student child, User caller) {
        Map<String, TermReportArea> lines = reportAreas.findByReportId(report.getId()).stream()
                .collect(Collectors.toMap(TermReportArea::getArea, x -> x));
        Map<String, List<ObservationRow>> evidence = observations
                .findByTenantIdAndStudentIdAndObservedOnBetweenOrderByObservedOnAsc(report.getTenantId(),
                        child.getId(), report.getPeriodFrom(), report.getPeriodTo())
                .stream().map(o -> row(o, caller)).collect(Collectors.groupingBy(ObservationRow::areaKey));
        List<AreaLine> areas = new ArrayList<>();
        for (DevelopmentArea a : DevelopmentArea.values()) {
            TermReportArea line = lines.get(a.name());
            Progress p = line == null ? null : Progress.fromName(line.getProgress()).orElse(null);
            areas.add(new AreaLine(a.name(), a.label(), p == null ? null : p.name(), p == null ? null : p.label(),
                    line == null ? null : line.getComment(), evidence.getOrDefault(a.name(), List.of())));
        }
        return new ReportSheet(report.getId(), child.getId(), name(child), report.getTitle(), period(report),
                report.getPublishedAt() != null, report.getOverallComment(), List.copyOf(areas));
    }

    private List<ReportRow> reportRows(Student child, boolean publishedOnly) {
        return reports.findByTenantIdAndStudentIdOrderByPeriodFromDesc(child.getTenantId(), child.getId()).stream()
                .filter(r -> !publishedOnly || r.getPublishedAt() != null)
                .map(r -> new ReportRow(r.getId(), r.getTitle(), period(r), r.getPublishedAt() != null))
                .toList();
    }

    private ObservationRow row(Observation o, User caller) {
        DevelopmentArea area = DevelopmentArea.fromName(o.getArea()).orElse(DevelopmentArea.COGNITIVE);
        return new ObservationRow(o.getId(), DAY.format(o.getObservedOn()), area.name(), area.label(), o.getNote(),
                link(o.getPhotoThumbKey()), link(o.getPhotoDisplayKey()), o.isSharedWithParents(),
                caller != null && canDelete(o, caller));
    }

    private Optional<Student> parentsChild(Authentication authentication, UUID studentId) {
        Parent parent = currentUsers.getCurrentParent(authentication)
                .orElseThrow(() -> new AccessDeniedException("Parents only."));
        List<Student> children = students.findByParentsContaining(parent);
        return children.stream().filter(s -> studentId != null && s.getId().equals(studentId)).findFirst()
                .or(() -> children.stream().filter(nurseryClasses::isEarlyYears).findFirst())
                .filter(nurseryClasses::isEarlyYears);
    }

    private TermReport report(User caller, UUID reportId) {
        return reports.findByIdAndTenantId(reportId, caller.getTenantId())
                .orElseThrow(() -> new IllegalArgumentException("That report isn't there any more."));
    }

    private static boolean canDelete(Observation o, User caller) {
        return caller.getRole() == UserRole.ADMIN || caller.getId().equals(o.getCreatedBy());
    }

    private String link(String key) {
        if (key == null || !media.available()) {
            return null;
        }
        try {
            return media.readUrl(key, LINK_LIFETIME).toString();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private void deleteQuietly(String key) {
        if (key == null) return;
        try {
            media.delete(key);
        } catch (RuntimeException ignored) {
            // A stray image is a tidy-up job, not a reason to fail the delete.
        }
    }

    private Student child(User caller, UUID studentId) {
        return nurseryClasses.childFor(caller, studentId)
                .orElseThrow(() -> new AccessDeniedException("That child isn't in one of your nursery classes."));
    }

    private User caller(Authentication authentication) {
        return currentUsers.getCurrentUser(authentication).orElseThrow(() -> new AccessDeniedException("Sign in."));
    }

    private static String period(TermReport r) {
        return DAY.format(r.getPeriodFrom()) + " to " + DAY.format(r.getPeriodTo());
    }

    private static String name(Student s) {
        return ((s.getFirstName() == null ? "" : s.getFirstName()) + " "
                + (s.getLastName() == null ? "" : s.getLastName())).trim();
    }
}
