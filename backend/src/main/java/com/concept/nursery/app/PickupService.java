package com.concept.nursery.app;

import com.concept.common.AuditLogService;
import com.concept.notification.app.NotificationPublisher;
import com.concept.nursery.data.Pickup;
import com.concept.nursery.data.PickupRepository;
import com.concept.nursery.domain.CollectorKind;
import com.concept.nursery.domain.PickupRules;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.Parent;
import com.concept.shared.data.PickupContact;
import com.concept.shared.data.PickupContactRepository;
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

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Secure pick-up for nursery children: staff mark each child in at drop-off
 * and out at home time, choosing who collected them from the child's own
 * list. Parents are told straight away, every time.
 */
@Service
public class PickupService {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    /** Someone who may collect the child: {@code key} is what the form sends back. */
    public record Collector(String key, String name, String relation) {
    }

    public record ChildCard(UUID studentId, String name, String status, String arrivedAt, String collectedAt,
                            String collectedBy, boolean offList, List<Collector> collectors,
                            boolean canUndoArrival, boolean canUndoCollection) {
    }

    public record Board(UUID classId, String classLabel, List<DailyReportService.ClassOption> classes,
                        List<ChildCard> children, int inSchool, int collected, int notArrived, boolean office) {
    }

    /** Today, as a parent sees it. */
    public record ParentToday(boolean available, String childName, String status, String arrivedAt,
                              String collectedAt, String collectedBy, boolean offList) {
    }

    private final PickupRepository pickups;
    private final PickupContactRepository contacts;
    private final StudentRepository students;
    private final NurseryClasses nurseryClasses;
    private final CurrentUserService currentUsers;
    private final NotificationPublisher notifications;
    private final AuditLogService audit;
    private final Clock clock;

    @Autowired
    public PickupService(PickupRepository pickups, PickupContactRepository contacts, StudentRepository students,
                         NurseryClasses nurseryClasses, CurrentUserService currentUsers,
                         NotificationPublisher notifications, AuditLogService audit) {
        this(pickups, contacts, students, nurseryClasses, currentUsers, notifications, audit,
                Clock.systemDefaultZone());
    }

    PickupService(PickupRepository pickups, PickupContactRepository contacts, StudentRepository students,
                  NurseryClasses nurseryClasses, CurrentUserService currentUsers,
                  NotificationPublisher notifications, AuditLogService audit, Clock clock) {
        this.pickups = pickups;
        this.contacts = contacts;
        this.students = students;
        this.nurseryClasses = nurseryClasses;
        this.currentUsers = currentUsers;
        this.notifications = notifications;
        this.audit = audit;
        this.clock = clock;
    }

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private ZoneId zone() {
        return clock.getZone();
    }

    // ─── Staff ────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Board board(Authentication authentication, UUID classId) {
        User caller = caller(authentication);
        List<ClassSection> mine = nurseryClasses.classesFor(caller);
        List<DailyReportService.ClassOption> options = mine.stream()
                .map(c -> new DailyReportService.ClassOption(c.getId(), NurseryClasses.label(c))).toList();
        ClassSection selected = classId == null ? mine.stream().findFirst().orElse(null)
                : mine.stream().filter(c -> c.getId().equals(classId)).findFirst().orElse(null);
        boolean office = isOffice(caller);
        if (selected == null) {
            return new Board(null, null, options, List.of(), 0, 0, 0, office);
        }
        List<Student> roster = nurseryClasses.roster(selected);
        Map<UUID, Pickup> today = pickups.findByTenantIdAndDayAndStudentIdIn(caller.getTenantId(), today(),
                        roster.stream().map(Student::getId).toList())
                .stream().collect(Collectors.toMap(Pickup::getStudentId, Function.identity()));
        Instant now = clock.instant();
        List<ChildCard> cards = new ArrayList<>();
        int in = 0, out = 0, none = 0;
        for (Student s : roster) {
            Pickup p = today.get(s.getId());
            String status = statusOf(p);
            switch (status) {
                case "COLLECTED" -> out++;
                case "IN_SCHOOL" -> in++;
                default -> none++;
            }
            cards.add(new ChildCard(s.getId(), name(s), status,
                    p == null ? null : time(p.getArrivedAt()), p == null ? null : time(p.getCollectedAt()),
                    p == null ? null : who(p), p != null && CollectorKind.OTHER.name().equals(p.getCollectorKind()),
                    collectorsFor(s),
                    p != null && p.getCollectedAt() == null && PickupRules.canUndo(p.getArrivedAt(), now),
                    p != null && PickupRules.canUndo(p.getCollectedAt(), now)));
        }
        return new Board(selected.getId(), NurseryClasses.label(selected), options, List.copyOf(cards), in, out, none,
                office);
    }

    /** Marks the child in. Already in: nothing changes, and the parents are not told twice. */
    @Transactional
    public String arrive(Authentication authentication, UUID studentId) {
        User caller = caller(authentication);
        Student child = child(caller, studentId);
        Pickup p = todayFor(caller, child);
        if (p.getCollectedAt() != null) {
            throw new IllegalArgumentException(child.getFirstName() + " has already gone home today.");
        }
        if (p.getArrivedAt() != null) {
            return child.getFirstName() + " is already marked in.";
        }
        Instant now = clock.instant();
        p.arrive(now, caller.getId());
        pickups.save(p);
        notifications.pickupUpdate(child, caller.getTenantId(), caller.getAcademicYearId(),
                child.getFirstName() + " arrived at school", "Marked in at " + time(now));
        return child.getFirstName() + " is in.";
    }

    /**
     * Hands the child over.
     *
     * @param collectorKey "PARENT:&lt;id&gt;", "CONTACT:&lt;id&gt;" or "OTHER"
     */
    @Transactional
    public String collect(Authentication authentication, UUID studentId, String collectorKey,
                          String otherName, String otherRelation, String reason) {
        User caller = caller(authentication);
        Student child = child(caller, studentId);
        Pickup p = todayFor(caller, child);
        if (p.getCollectedAt() != null) {
            throw new IllegalArgumentException(child.getFirstName() + " was already collected by " + who(p)
                    + " at " + time(p.getCollectedAt()) + ".");
        }
        if (collectorKey == null || collectorKey.isBlank()) {
            throw new IllegalArgumentException("Choose who is collecting " + child.getFirstName() + ".");
        }
        Instant now = clock.instant();
        String body;
        if (collectorKey.equals(CollectorKind.OTHER.name())) {
            PickupRules.checkOffList(isOffice(caller), otherName, otherRelation, reason);
            String name = otherName.trim();
            String relation = otherRelation.trim();
            p.collect(now, CollectorKind.OTHER.name(), null, name, relation, caller.getId(), reason.trim());
            body = name + " (" + relation + ") collected " + child.getFirstName() + " at " + time(now)
                    + ". They are not on your pick-up list; the office allowed it: " + reason.trim();
            audit.log(authentication, "PICKUP_OFF_LIST", "Student", child.getId(),
                    name(child) + " released to " + name + " (" + relation + "): " + reason.trim());
        } else {
            Collector chosen = collectorsFor(child).stream().filter(c -> c.key().equals(collectorKey)).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException(
                            "That person isn't on " + child.getFirstName() + "'s pick-up list."));
            String[] parts = chosen.key().split(":", 2);
            p.collect(now, parts[0], UUID.fromString(parts[1]), chosen.name(), chosen.relation(), caller.getId(), null);
            body = "Collected by " + chosen.name()
                    + (chosen.relation() == null || chosen.relation().isBlank() ? "" : " (" + chosen.relation() + ")")
                    + " at " + time(now);
        }
        if (p.getArrivedAt() == null) {
            // Never marked in -- a busy morning. They were here, so say so.
            p.arrive(now, caller.getId());
        }
        pickups.save(p);
        notifications.pickupUpdate(child, caller.getTenantId(), caller.getAcademicYearId(),
                child.getFirstName() + " has gone home", body);
        return child.getFirstName() + " has been collected by " + who(p) + ".";
    }

    /** Undoes a mistaken mark, within the undo window, and tells the parents it was a mistake. */
    @Transactional
    public String undo(Authentication authentication, UUID studentId) {
        User caller = caller(authentication);
        Student child = child(caller, studentId);
        Pickup p = pickups.findByTenantIdAndStudentIdAndDay(caller.getTenantId(), child.getId(), today())
                .orElseThrow(() -> new IllegalArgumentException("There's nothing to undo for " + child.getFirstName() + "."));
        Instant now = clock.instant();
        String what;
        if (p.getCollectedAt() != null) {
            if (!PickupRules.canUndo(p.getCollectedAt(), now)) {
                throw new IllegalArgumentException("It's too late to undo " + child.getFirstName() + "'s pick-up.");
            }
            p.clearCollection();
            what = "the pick-up";
        } else if (p.getArrivedAt() != null) {
            if (!PickupRules.canUndo(p.getArrivedAt(), now)) {
                throw new IllegalArgumentException("It's too late to undo " + child.getFirstName() + "'s arrival.");
            }
            p.clearArrival();
            what = "the arrival";
        } else {
            throw new IllegalArgumentException("There's nothing to undo for " + child.getFirstName() + ".");
        }
        pickups.save(p);
        audit.log(authentication, "PICKUP_UNDONE", "Student", child.getId(), name(child) + ": " + what + " undone");
        notifications.pickupUpdate(child, caller.getTenantId(), caller.getAcademicYearId(),
                "Correction for " + child.getFirstName(),
                "Please ignore the last update: " + what + " was marked by mistake.");
        return "Undone " + what + " for " + child.getFirstName() + ".";
    }

    // ─── Parent ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public ParentToday forParent(Authentication authentication, UUID studentId) {
        Parent parent = currentUsers.getCurrentParent(authentication)
                .orElseThrow(() -> new AccessDeniedException("Parents only."));
        List<Student> children = students.findByParentsContaining(parent);
        Student child = children.stream().filter(s -> studentId != null && s.getId().equals(studentId)).findFirst()
                .orElse(children.stream().filter(nurseryClasses::isEarlyYears).findFirst().orElse(null));
        if (child == null || !nurseryClasses.isEarlyYears(child)) {
            return new ParentToday(false, child == null ? null : child.getFirstName(), null, null, null, null, false);
        }
        Optional<Pickup> p = pickups.findByTenantIdAndStudentIdAndDay(child.getTenantId(), child.getId(), today());
        return new ParentToday(true, child.getFirstName(), statusOf(p.orElse(null)),
                p.map(x -> time(x.getArrivedAt())).orElse(null), p.map(x -> time(x.getCollectedAt())).orElse(null),
                p.map(PickupService::who).orElse(null),
                p.map(x -> CollectorKind.OTHER.name().equals(x.getCollectorKind())).orElse(false));
    }

    // ─── Helpers ──────────────────────────────────────────────────────────

    /** The child's guardians and authorised contacts, guardians first. */
    List<Collector> collectorsFor(Student child) {
        List<Collector> list = new ArrayList<>();
        if (child.getParents() != null) {
            child.getParents().stream()
                    .sorted(java.util.Comparator.comparing(p -> String.valueOf(p.getFirstName())))
                    .forEach(p -> list.add(new Collector(CollectorKind.PARENT.name() + ":" + p.getId(),
                            ((p.getFirstName() == null ? "" : p.getFirstName()) + " "
                                    + (p.getLastName() == null ? "" : p.getLastName())).trim(), "Parent")));
        }
        for (PickupContact c : contacts.findByStudentIdAndTenantIdOrderByNameAsc(child.getId(), child.getTenantId())) {
            list.add(new Collector(CollectorKind.CONTACT.name() + ":" + c.getId(), c.getName(), c.getRelationship()));
        }
        return list;
    }

    private Pickup todayFor(User caller, Student child) {
        return pickups.findByTenantIdAndStudentIdAndDay(caller.getTenantId(), child.getId(), today())
                .orElseGet(() -> new Pickup(caller.getTenantId(), child.getId(), today()));
    }

    private Student child(User caller, UUID studentId) {
        return nurseryClasses.childFor(caller, studentId)
                .orElseThrow(() -> new AccessDeniedException("That child isn't in one of your nursery classes."));
    }

    private User caller(Authentication authentication) {
        return currentUsers.getCurrentUser(authentication).orElseThrow(() -> new AccessDeniedException("Sign in."));
    }

    /** The school office: an admin account, whether a full admin or an office role such as Front office. */
    private static boolean isOffice(User user) {
        return user.getRole() == UserRole.ADMIN;
    }

    private static String statusOf(Pickup p) {
        if (p == null || (p.getArrivedAt() == null && p.getCollectedAt() == null)) return "NOT_ARRIVED";
        return p.getCollectedAt() != null ? "COLLECTED" : "IN_SCHOOL";
    }

    private static String who(Pickup p) {
        if (p.getCollectorName() == null) return null;
        String rel = p.getCollectorRelation();
        return p.getCollectorName() + (rel == null || rel.isBlank() ? "" : " (" + rel + ")");
    }

    private String time(Instant at) {
        return at == null ? null : TIME.format(at.atZone(zone())).toLowerCase(Locale.ENGLISH);
    }

    private static String name(Student s) {
        return ((s.getFirstName() == null ? "" : s.getFirstName()) + " "
                + (s.getLastName() == null ? "" : s.getLastName())).trim();
    }
}
