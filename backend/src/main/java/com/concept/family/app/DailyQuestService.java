package com.concept.family.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.family.data.DailyQuest;
import com.concept.family.data.DailyQuestDay;
import com.concept.family.data.DailyQuestDayRepository;
import com.concept.family.data.DailyQuestRepository;
import com.concept.parent.data.ParentQuest;
import com.concept.parent.data.ParentQuestRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Daily quests: something a family child does every day, for a number of days
 * ("Read 20 pages -- 21 days") or with no end ("Practise piano").
 *
 * The child ticks today; the parent approves or rejects each tick. Each
 * approved day pays {@code xpPerDay}; finishing pays the bonus once. A quest
 * with no end pays the bonus at 7, 30 and 100 days instead. Whether a missed
 * day restarts the count is the parent's choice (see {@link DailyProgress}).
 *
 * XP is paid the same way volunteer tasks pay it: an APPROVED parent quest per
 * payment plus the child's spendable balance, so levels, badges, streaks and
 * charts count it with nothing new to learn.
 */
@Service
public class DailyQuestService {

    public static final int MAX_XP_PER_DAY = 200;
    public static final int MAX_BONUS = 2000;
    public static final int MAX_DAYS = 365;
    public static final int MAX_ACTIVE_PER_CHILD = 10;
    /** Days at which a quest with no end pays its bonus. */
    public static final List<Integer> MILESTONES = List.of(7, 30, 100);
    /** Days shown on a quest's little calendar. */
    private static final int CALENDAR_DAYS = 14;

    static final String DAY_PREFIX = "🔁 ";
    static final String BONUS_PREFIX = "🏁 ";

    public record CreateRequest(UUID studentId, String title, String emoji, Integer xpPerDay, Integer targetDays,
                                Integer bonusXp, Boolean restartOnMiss, Integer allowedMissesPerWeek) {}

    public record Review(Boolean approved) {}

    /** What a parent may change on a running daily quest: its name and what it pays. */
    public record EditRequest(String title, Integer xpPerDay, Integer bonusXp) {}

    private final DailyQuestRepository quests;
    private final DailyQuestDayRepository days;
    private final ParentQuestRepository parentQuests;
    private final StudentMetricRepository metrics;
    private final FamilyEngagementService engagement;

    public DailyQuestService(DailyQuestRepository quests, DailyQuestDayRepository days, ParentQuestRepository parentQuests,
                             StudentMetricRepository metrics, FamilyEngagementService engagement) {
        this.quests = quests;
        this.days = days;
        this.parentQuests = parentQuests;
        this.metrics = metrics;
        this.engagement = engagement;
    }

    // ─── Parent ─────────────────────────────────────────────────────────────

    /** Sets a daily quest for one child, or for every child when no child is named. */
    @Transactional
    public List<Map<String, Object>> create(CreateRequest req, Authentication auth) {
        Parent parent = engagement.requireParent(auth);
        if (req == null) throw FamilyException.badRequest("Tell us about the daily quest.");
        String title = FamilyEngagementService.cleanTitle(req.title(), "Give the daily quest a name.");
        int xp = between(req.xpPerDay(), 1, MAX_XP_PER_DAY, "XP per day");
        Integer target = req.targetDays() == null ? null : between(req.targetDays(), 2, MAX_DAYS, "Number of days");
        int bonus = req.bonusXp() == null ? 0 : between(req.bonusXp(), 0, MAX_BONUS, "Bonus");
        boolean restart = Boolean.TRUE.equals(req.restartOnMiss());
        int allowed = req.allowedMissesPerWeek() == null ? 0 : between(req.allowedMissesPerWeek(), 0, 6, "Allowed misses");

        List<Student> kids = req.studentId() == null
                ? engagement.children(parent)
                : List.of(engagement.requireOwnChild(auth, req.studentId()));
        if (kids.isEmpty()) throw FamilyException.badRequest("Add a child first.");

        List<Map<String, Object>> out = new ArrayList<>();
        for (Student kid : kids) {
            if (quests.countByStudentIdAndTenantIdAndStatus(kid.getId(), kid.getTenantId(), "ACTIVE") >= MAX_ACTIVE_PER_CHILD) {
                throw FamilyException.conflict(kid.getFirstName() + " already has " + MAX_ACTIVE_PER_CHILD
                        + " daily quests. Stop one before adding another.");
            }
            DailyQuest q = new DailyQuest();
            q.setId(UUID.randomUUID());
            q.setTenantId(kid.getTenantId());
            q.setAcademicYearId(kid.getAcademicYearId());
            q.setStudentId(kid.getId());
            q.setTitle(title);
            q.setEmoji(FamilyEngagementService.cleanEmoji(req.emoji()));
            q.setXpPerDay(xp);
            q.setTargetDays(target);
            q.setBonusXp(bonus);
            q.setRestartOnMiss(restart);
            q.setAllowedMissesPerWeek(restart ? allowed : 0);
            q.setStatus("ACTIVE");
            q.setStartedOn(FamilyEngagementService.today());
            q.setMilestonePaid(0);
            q.setCreatedByUserId(parent.getUserId());
            q.setCreatedAt(Instant.now());
            quests.save(q);
            out.add(view(q, List.of(), kid));
        }
        return out;
    }

    /** A child's daily quests, active first, for the parent. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> forChild(UUID studentId, Authentication auth) {
        Student kid = engagement.requireOwnChild(auth, studentId);
        return views(kid, false);
    }

    /** The parent ends a quest. What was earned stays earned. */
    @Transactional
    public Map<String, Object> stop(UUID id, Authentication auth) {
        Parent parent = engagement.requireParent(auth);
        DailyQuest q = quests.findByIdAndTenantId(id, parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That daily quest isn't on your family's account."));
        Student kid = engagement.requireOwnChild(auth, q.getStudentId());
        if ("ACTIVE".equals(q.getStatus())) {
            q.setStatus("STOPPED");
            q.setFinishedAt(Instant.now());
            quests.save(q);
        }
        return view(q, ticks(List.of(q)), kid);
    }

    /**
     * The parent renames a running daily quest or changes what it pays. Days
     * already paid keep what they paid; the new XP counts from the next approval.
     * Length and missed-day rules stay as they were, since the progress so far
     * was earned under them.
     */
    @Transactional
    public Map<String, Object> edit(UUID id, EditRequest req, Authentication auth) {
        Parent parent = engagement.requireParent(auth);
        if (req == null) throw FamilyException.badRequest("Nothing to change.");
        DailyQuest q = quests.findByIdAndTenantId(id, parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That daily quest isn't on your family's account."));
        Student kid = engagement.requireOwnChild(auth, q.getStudentId());
        if (!"ACTIVE".equals(q.getStatus())) throw FamilyException.conflict("That daily quest has ended, so it can't be changed.");
        if (req.title() != null) q.setTitle(FamilyEngagementService.cleanTitle(req.title(), "Give the daily quest a name."));
        if (req.xpPerDay() != null) q.setXpPerDay(between(req.xpPerDay(), 1, MAX_XP_PER_DAY, "XP per day"));
        if (req.bonusXp() != null) q.setBonusXp(between(req.bonusXp(), 0, MAX_BONUS, "Bonus"));
        quests.save(q);
        return view(q, ticks(List.of(q)), kid);
    }

    /** Approves or rejects one day's tick. An approval pays the day, and the bonus when it finishes the quest. */
    @Transactional
    public Map<String, Object> review(UUID dayId, Review req, Authentication auth) {
        Parent parent = engagement.requireParent(auth);
        DailyQuestDay day = days.findByIdAndTenantId(dayId, parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That day isn't on your family's account."));
        Student kid = engagement.requireOwnChild(auth, day.getStudentId());
        DailyQuest q = quests.findByIdAndTenantId(day.getDailyQuestId(), parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That daily quest isn't on your family's account."));
        if (!"SUBMITTED".equals(day.getStatus())) {
            throw FamilyException.conflict("That day has already been checked.");
        }
        boolean approved = req != null && Boolean.TRUE.equals(req.approved());
        day.setReviewedAt(Instant.now());
        if (!approved) {
            day.setStatus("REJECTED");
            days.save(day);
            return view(q, ticks(List.of(q)), kid);
        }
        day.setStatus("APPROVED");
        List<DailyQuestDay> all = ticks(List.of(q));
        all.removeIf(d -> d.getId().equals(day.getId()));
        all.add(day);
        DailyProgress.Result p = progress(q, all);
        day.setQuestId(pay(kid, parent, DAY_PREFIX + q.getTitle() + " · day " + p.done(), q.getXpPerDay()));
        days.save(day);

        if (q.getTargetDays() != null) {
            if (p.done() >= q.getTargetDays() && "ACTIVE".equals(q.getStatus())) {
                if (q.getBonusXp() > 0) pay(kid, parent, BONUS_PREFIX + q.getTitle() + " -- all " + q.getTargetDays() + " days!", q.getBonusXp());
                q.setStatus("COMPLETED");
                q.setFinishedAt(Instant.now());
                quests.save(q);
            }
        } else {
            for (int m : MILESTONES) {
                if (p.done() >= m && m > q.getMilestonePaid()) {
                    if (q.getBonusXp() > 0) pay(kid, parent, BONUS_PREFIX + q.getTitle() + " -- " + m + " days!", q.getBonusXp());
                    q.setMilestonePaid(m);
                    quests.save(q);
                }
            }
        }
        return view(q, all, kid);
    }

    // ─── Child ──────────────────────────────────────────────────────────────

    /** The child's daily quests: the active ones, and any finished in the last three days. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> mine(Authentication auth) {
        return views(engagement.requireKid(auth), true);
    }

    /** The child says today is done; it waits for the parent. */
    @Transactional
    public Map<String, Object> tickToday(UUID id, Authentication auth) {
        Student kid = engagement.requireKid(auth);
        DailyQuest q = quests.findByIdAndTenantId(id, kid.getTenantId())
                .filter(x -> x.getStudentId().equals(kid.getId()))
                .orElseThrow(() -> FamilyException.badRequest("That daily quest isn't yours."));
        if (!"ACTIVE".equals(q.getStatus())) throw FamilyException.conflict("That daily quest has ended.");
        LocalDate today = FamilyEngagementService.today();
        DailyQuestDay day = days.findByDailyQuestIdAndQuestDayAndTenantId(q.getId(), today, kid.getTenantId()).orElse(null);
        if (day != null && !"REJECTED".equals(day.getStatus())) {
            throw FamilyException.conflict("Today is already ticked.");
        }
        if (day == null) {
            day = new DailyQuestDay();
            day.setId(UUID.randomUUID());
            day.setTenantId(kid.getTenantId());
            day.setAcademicYearId(kid.getAcademicYearId());
            day.setDailyQuestId(q.getId());
            day.setStudentId(kid.getId());
            day.setQuestDay(today);
        }
        // A day the parent said no to can be tried again the same day.
        day.setStatus("SUBMITTED");
        day.setSubmittedAt(Instant.now());
        day.setReviewedAt(null);
        days.save(day);
        return view(q, ticks(List.of(q)), kid);
    }

    /**
     * The child takes today off. It earns nothing and uses one of the week's
     * allowed misses, but keeps the run of days going. When the quest restarts
     * on misses and none are left this week, a skip is refused rather than
     * letting it start the quest again.
     */
    @Transactional
    public Map<String, Object> skipToday(UUID id, Authentication auth) {
        Student kid = engagement.requireKid(auth);
        DailyQuest q = quests.findByIdAndTenantId(id, kid.getTenantId())
                .filter(x -> x.getStudentId().equals(kid.getId()))
                .orElseThrow(() -> FamilyException.badRequest("That daily quest isn't yours."));
        if (!"ACTIVE".equals(q.getStatus())) throw FamilyException.conflict("That daily quest has ended.");
        LocalDate today = FamilyEngagementService.today();
        List<DailyQuestDay> all = ticks(List.of(q));
        DailyQuestDay day = all.stream().filter(d -> d.getDailyQuestId().equals(q.getId()) && today.equals(d.getQuestDay()))
                .findFirst().orElse(null);
        if (day != null && !"REJECTED".equals(day.getStatus())) {
            throw FamilyException.conflict("SKIPPED".equals(day.getStatus()) ? "Today is already skipped." : "Today is already ticked.");
        }
        Integer left = skipsLeft(q, progress(q, all));
        if (left != null && left == 0) {
            throw FamilyException.conflict("No skips left this week -- skipping would start the quest again.");
        }
        if (day == null) {
            day = new DailyQuestDay();
            day.setId(UUID.randomUUID());
            day.setTenantId(kid.getTenantId());
            day.setAcademicYearId(kid.getAcademicYearId());
            day.setDailyQuestId(q.getId());
            day.setStudentId(kid.getId());
            day.setQuestDay(today);
        }
        day.setStatus("SKIPPED");
        day.setSubmittedAt(Instant.now());
        day.setReviewedAt(null);
        days.save(day);
        return view(q, ticks(List.of(q)), kid);
    }

    /** Skips left this week: null when misses don't restart the quest (no limit). */
    private static Integer skipsLeft(DailyQuest q, DailyProgress.Result p) {
        return q.isRestartOnMiss() ? Math.max(0, q.getAllowedMissesPerWeek() - p.missesThisWeek()) : null;
    }

    // ─── Shared ─────────────────────────────────────────────────────────────

    /** Ticks waiting for the parent, across one child's quests: for the inbox and the child cards. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> waiting(Student kid) {
        List<DailyQuestDay> pending = days.findByStudentIdAndTenantIdAndStatus(kid.getId(), kid.getTenantId(), "SUBMITTED");
        if (pending.isEmpty()) return List.of();
        Map<UUID, DailyQuest> byId = quests.findByStudentIdAndTenantIdOrderByCreatedAtDesc(kid.getId(), kid.getTenantId())
                .stream().collect(Collectors.toMap(DailyQuest::getId, q -> q));
        List<DailyQuestDay> all = ticks(byId.values().stream().toList());
        List<Map<String, Object>> out = new ArrayList<>();
        for (DailyQuestDay d : pending) {
            DailyQuest q = byId.get(d.getDailyQuestId());
            if (q == null) continue;
            DailyProgress.Result p = progress(q, all.stream().filter(t -> t.getDailyQuestId().equals(q.getId())).toList());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("dayId", d.getId());
            m.put("questId", q.getId());
            m.put("title", q.getTitle());
            m.put("emoji", q.getEmoji());
            m.put("xp", q.getXpPerDay());
            m.put("date", d.getQuestDay().toString());
            m.put("dayNumber", p.done() + 1);
            m.put("targetDays", q.getTargetDays());
            m.put("at", d.getSubmittedAt() == null ? null : d.getSubmittedAt().toString());
            out.add(m);
        }
        out.sort(Comparator.comparing(m -> (String) m.get("date")));
        return out;
    }

    private List<Map<String, Object>> views(Student kid, boolean forChild) {
        List<DailyQuest> list = quests.findByStudentIdAndTenantIdOrderByCreatedAtDesc(kid.getId(), kid.getTenantId());
        Instant recent = Instant.now().minusSeconds(3 * 24 * 3600L);
        if (forChild) {
            list = list.stream().filter(q -> "ACTIVE".equals(q.getStatus())
                    || ("COMPLETED".equals(q.getStatus()) && q.getFinishedAt() != null && q.getFinishedAt().isAfter(recent))).toList();
        }
        List<DailyQuestDay> all = ticks(list);
        Map<UUID, List<DailyQuestDay>> byQuest = all.stream().collect(Collectors.groupingBy(DailyQuestDay::getDailyQuestId));
        List<Map<String, Object>> out = new ArrayList<>();
        for (DailyQuest q : list) out.add(view(q, byQuest.getOrDefault(q.getId(), List.of()), kid));
        List<String> order = List.of("ACTIVE", "COMPLETED", "STOPPED");
        out.sort(Comparator.comparingInt(m -> order.indexOf((String) m.get("status"))));
        return out;
    }

    private List<DailyQuestDay> ticks(List<DailyQuest> list) {
        if (list.isEmpty()) return new ArrayList<>();
        return new ArrayList<>(days.findByDailyQuestIdInAndTenantId(
                list.stream().map(DailyQuest::getId).toList(), list.get(0).getTenantId()));
    }

    private static Map<LocalDate, String> tickMap(DailyQuest q, List<DailyQuestDay> ticks) {
        Map<LocalDate, String> m = new HashMap<>();
        for (DailyQuestDay d : ticks) if (d.getDailyQuestId().equals(q.getId())) m.put(d.getQuestDay(), d.getStatus());
        return m;
    }

    private static DailyProgress.Result progress(DailyQuest q, List<DailyQuestDay> ticks) {
        LocalDate end = "ACTIVE".equals(q.getStatus()) || q.getFinishedAt() == null
                ? FamilyEngagementService.today()
                : q.getFinishedAt().atZone(FamilyEngagementService.ZONE).toLocalDate();
        return DailyProgress.of(q.getStartedOn(), end, tickMap(q, ticks), q.isRestartOnMiss(), q.getAllowedMissesPerWeek());
    }

    Map<String, Object> view(DailyQuest q, List<DailyQuestDay> ticks, Student kid) {
        LocalDate today = FamilyEngagementService.today();
        Map<LocalDate, String> map = tickMap(q, ticks);
        DailyProgress.Result p = progress(q, ticks);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", q.getId());
        m.put("studentId", q.getStudentId());
        m.put("childName", kid.getFirstName());
        m.put("title", q.getTitle());
        m.put("emoji", q.getEmoji());
        m.put("xpPerDay", q.getXpPerDay());
        m.put("targetDays", q.getTargetDays());
        m.put("bonusXp", q.getBonusXp());
        m.put("restartOnMiss", q.isRestartOnMiss());
        m.put("allowedMissesPerWeek", q.getAllowedMissesPerWeek());
        m.put("status", q.getStatus());
        m.put("startedOn", q.getStartedOn().toString());
        m.put("done", p.done());
        m.put("run", p.run());
        m.put("restarts", p.restarts());
        m.put("missesThisWeek", p.missesThisWeek());
        m.put("skipped", p.skipped());
        Integer left = skipsLeft(q, p);
        m.put("skipsLeftThisWeek", left);
        m.put("progress", q.getTargetDays() == null ? null : Math.min(100, Math.round(p.done() * 100f / q.getTargetDays())));
        m.put("nextMilestone", q.getTargetDays() != null ? null
                : MILESTONES.stream().filter(x -> x > p.done()).findFirst().orElse(null));
        String t = map.get(today);
        m.put("today", t == null ? "NONE" : t);
        boolean open = "ACTIVE".equals(q.getStatus()) && (t == null || "REJECTED".equals(t));
        m.put("canTick", open);
        m.put("canSkip", open && (left == null || left > 0));
        List<Map<String, Object>> cal = new ArrayList<>();
        for (int i = CALENDAR_DAYS - 1; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("date", d.toString());
            c.put("label", d.getDayOfWeek().getDisplayName(TextStyle.NARROW, Locale.ENGLISH));
            c.put("day", d.getDayOfMonth());
            c.put("state", DailyProgress.state(d, q.getStartedOn(), today, map.get(d)).name());
            cal.add(c);
        }
        m.put("calendar", cal);
        m.put("waiting", ticks.stream().filter(d -> d.getDailyQuestId().equals(q.getId()) && "SUBMITTED".equals(d.getStatus()))
                .sorted(Comparator.comparing(DailyQuestDay::getQuestDay))
                .map(d -> Map.<String, Object>of("dayId", d.getId(), "date", d.getQuestDay().toString())).toList());
        return m;
    }

    /** Pays XP: an APPROVED parent quest (so it counts towards levels) and the spendable balance. */
    private UUID pay(Student kid, Parent parent, String title, int xp) {
        Instant now = Instant.now();
        ParentQuest pq = new ParentQuest();
        pq.setId(UUID.randomUUID());
        pq.setTenantId(kid.getTenantId());
        pq.setAcademicYearId(kid.getAcademicYearId());
        pq.setParent(parent);
        pq.setStudent(kid);
        pq.setTaskDescription(title.length() > 120 ? title.substring(0, 120) : title);
        pq.setXpBounty(xp);
        pq.setStatus("APPROVED");
        pq.setCreatedAt(now);
        pq.setApprovedAt(now);
        parentQuests.save(pq);

        StudentMetric metric = metrics.findByStudentId(kid.getId()).orElseGet(() -> {
            StudentMetric m = new StudentMetric();
            m.setId(UUID.randomUUID());
            m.setStudent(kid);
            m.setTenantId(kid.getTenantId());
            m.setAcademicYearId(kid.getAcademicYearId());
            m.setSchoolXp(0);
            m.setParentXp(0);
            m.setActiveStreak(0);
            return m;
        });
        metric.setParentXp((metric.getParentXp() == null ? 0 : metric.getParentXp()) + xp);
        metrics.save(metric);
        return pq.getId();
    }

    private static int between(Integer v, int min, int max, String what) {
        if (v == null || v < min || v > max) {
            throw FamilyException.badRequest(what + " must be between " + min + " and " + max + ".");
        }
        return v;
    }
}
