package com.concept.family.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.family.data.StudentActivityDay;
import com.concept.family.data.StudentActivityDayRepository;
import com.concept.family.data.VolunteerTask;
import com.concept.family.data.VolunteerTaskRepository;
import com.concept.parent.data.ParentQuest;
import com.concept.parent.data.ParentQuestRepository;
import com.concept.parent.data.ParentReward;
import com.concept.parent.data.ParentRewardRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.CurrentUserService;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * What makes a family account worth opening every day: the rewards store,
 * streaks, levels, badges, avatars and a goal to save for.
 *
 * <h2>The store</h2>
 * Store items are {@link ParentReward} rows, one per child, so the parent
 * reward flow written for schools keeps working. Statuses:
 * <ul>
 *   <li>WISH -- a child asked for it; no price yet. The parent prices it
 *       (AVAILABLE) or declines it (DECLINED).</li>
 *   <li>AVAILABLE -- in the store, buyable for {@code xpCost}.</li>
 *   <li>CLAIMED_AWAITING_DELIVERY -- bought; the parent hands it over
 *       (DELIVERED). A repeatable item stays AVAILABLE and the purchase is a
 *       new row in this status.</li>
 *   <li>ARCHIVED -- taken out of the store by the parent.</li>
 * </ul>
 *
 * <h2>Levels and spending</h2>
 * A family child's level comes from XP <em>earned</em> (approved quests), and
 * spending comes out of the balance (StudentMetric). Before this the level was
 * the balance, so buying an ice cream could knock a child down a level -- the
 * opposite of what a reward should feel like.
 *
 * <h2>Streak</h2>
 * A day counts when the child opens their home screen. The streak is the run of
 * consecutive days ending today, or ending yesterday if today has not been
 * counted yet -- so it does not reset at midnight before the child has had a
 * chance to open the app.
 */
@Service
public class FamilyEngagementService {

    public static final int XP_PER_LEVEL = 500;
    static final int MAX_OPEN_WISHES = 10;
    static final int MAX_STORE_COST = 10000;
    static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");

    /** Avatars a child can pick, unlocked by level. */
    public record Avatar(String key, String emoji, String label, int unlockLevel) {}

    static final List<Avatar> AVATARS = List.of(
            new Avatar("fox", "🦊", "Fox", 1),
            new Avatar("panda", "🐼", "Panda", 1),
            new Avatar("tiger", "🐯", "Tiger", 1),
            new Avatar("frog", "🐸", "Frog", 2),
            new Avatar("owl", "🦉", "Owl", 3),
            new Avatar("dolphin", "🐬", "Dolphin", 4),
            new Avatar("lion", "🦁", "Lion", 5),
            new Avatar("astronaut", "🧑‍🚀", "Astronaut", 6),
            new Avatar("dragon", "🐲", "Dragon", 8),
            new Avatar("unicorn", "🦄", "Unicorn", 10));

    private final StudentRepository studentRepository;
    private final StudentMetricRepository studentMetricRepository;
    private final ParentQuestRepository parentQuestRepository;
    private final ParentRewardRepository parentRewardRepository;
    private final StudentActivityDayRepository activityRepository;
    private final TenantRepository tenantRepository;
    private final CurrentUserService currentUserService;

    @org.springframework.beans.factory.annotation.Autowired
    private VolunteerTaskRepository volunteerTasks;

    public FamilyEngagementService(StudentRepository studentRepository,
                                   StudentMetricRepository studentMetricRepository,
                                   ParentQuestRepository parentQuestRepository,
                                   ParentRewardRepository parentRewardRepository,
                                   StudentActivityDayRepository activityRepository,
                                   TenantRepository tenantRepository,
                                   CurrentUserService currentUserService) {
        this.studentRepository = studentRepository;
        this.studentMetricRepository = studentMetricRepository;
        this.parentQuestRepository = parentQuestRepository;
        this.parentRewardRepository = parentRewardRepository;
        this.activityRepository = activityRepository;
        this.tenantRepository = tenantRepository;
        this.currentUserService = currentUserService;
    }

    public record WishRequest(String title, String emoji) {}
    public record StoreItemRequest(UUID studentId, String title, String emoji, Integer xpCost, Boolean repeatable) {}
    public record PriceRequest(Integer xpCost, Boolean repeatable) {}
    public record GoalRequest(UUID rewardId) {}
    public record AvatarRequest(String key) {}

    // ─── Kid: home and profile ──────────────────────────────────────────────

    /** The child's home screen. Opening it is what counts today towards the streak. */
    @Transactional
    public Map<String, Object> kidHome(Authentication auth) {
        Student kid = requireKid(auth);
        boolean newToday = checkIn(kid);
        Facts f = facts(kid);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("child", childInfo(kid));
        m.put("level", levelInfo(f.lifetimeXp));
        m.put("balance", f.balance);
        Map<String, Object> streak = streakInfo(f);
        streak.put("newToday", newToday);
        m.put("streak", streak);

        List<ParentQuest> quests = parentQuestRepository.findByStudentId(kid.getId());
        m.put("openQuests", quests.stream().filter(q -> "PENDING".equals(q.getStatus()))
                .sorted(Comparator.comparing(ParentQuest::getCreatedAt, Comparator.nullsFirst(Comparator.reverseOrder())))
                .map(FamilyEngagementService::questView).toList());
        m.put("waitingQuests", quests.stream().filter(q -> isAwaiting(q.getStatus()))
                .map(FamilyEngagementService::questView).toList());
        // The kid's quest list shows what they have already finished, newest first.
        m.put("doneQuests", quests.stream().filter(q -> "APPROVED".equals(q.getStatus()))
                .sorted(Comparator.comparing(ParentQuest::getApprovedAt, Comparator.nullsFirst(Comparator.reverseOrder())))
                .limit(10)
                .map(FamilyEngagementService::questView).toList());

        List<ParentReward> rewards = parentRewardRepository.findByStudentId(kid.getId());
        m.put("store", rewards.stream().filter(r -> "AVAILABLE".equals(r.getStatus()))
                .sorted(Comparator.comparing(r -> r.getXpCost() == null ? 0 : r.getXpCost()))
                .map(r -> storeView(r, f.balance)).toList());
        m.put("claimed", rewards.stream().filter(r -> "CLAIMED_AWAITING_DELIVERY".equals(r.getStatus()))
                .map(r -> storeView(r, f.balance)).toList());
        m.put("wishCount", rewards.stream().filter(r -> "WISH".equals(r.getStatus())).count());
        m.put("goal", goalInfo(kid, rewards, f.balance));

        List<Map<String, Object>> badges = badges(f);
        m.put("badges", badgeSummary(badges));

        Map<String, Object> volunteer = new LinkedHashMap<>();
        volunteer.put("waiting", f.volunteer.stream().filter(v -> "SUBMITTED".equals(v.getStatus())).count());
        // Recently answered, for the home screen to celebrate the ones this
        // phone has not shown yet.
        volunteer.put("answered", f.volunteer.stream().filter(v -> v.getReviewedAt() != null).limit(5)
                .map(v -> {
                    Map<String, Object> a = new LinkedHashMap<>();
                    a.put("id", v.getId());
                    a.put("title", v.getTitle());
                    a.put("emoji", v.getEmoji() == null ? "🙋" : v.getEmoji());
                    a.put("rewarded", "REWARDED".equals(v.getStatus()));
                    a.put("xp", v.getXpAwarded());
                    a.put("comment", v.getParentComment());
                    return a;
                }).toList());
        m.put("volunteer", volunteer);
        return m;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> kidProfile(Authentication auth) {
        return profile(requireKid(auth));
    }

    /** The same profile, for the parent looking at one of their children. */
    @Transactional(readOnly = true)
    public Map<String, Object> childProfileForParent(UUID studentId, Authentication auth) {
        return profile(requireOwnChild(auth, studentId));
    }

    @Transactional
    public Map<String, Object> setAvatar(AvatarRequest req, Authentication auth) {
        Student kid = requireKid(auth);
        Avatar avatar = AVATARS.stream().filter(a -> req != null && a.key().equals(req.key())).findFirst()
                .orElseThrow(() -> FamilyException.badRequest("Choose one of the avatars shown."));
        int level = level(facts(kid).lifetimeXp);
        if (level < avatar.unlockLevel()) {
            throw FamilyException.forbidden("The " + avatar.label() + " unlocks at level " + avatar.unlockLevel() + ".");
        }
        kid.setAvatarKey(avatar.key());
        studentRepository.save(kid);
        return Map.of("avatar", avatarView(avatar, level));
    }

    @Transactional
    public Map<String, Object> setGoal(GoalRequest req, Authentication auth) {
        Student kid = requireKid(auth);
        if (req == null || req.rewardId() == null) {
            kid.setGoalRewardId(null);
        } else {
            ParentReward item = requireKidsItem(kid, req.rewardId());
            if (!"AVAILABLE".equals(item.getStatus())) {
                throw FamilyException.badRequest("You can only save for something in the store.");
            }
            kid.setGoalRewardId(item.getId());
        }
        studentRepository.save(kid);
        Facts f = facts(kid);
        return Map.of("goal", Objects.requireNonNullElse(
                goalInfo(kid, parentRewardRepository.findByStudentId(kid.getId()), f.balance), Map.of()));
    }

    // ─── Kid: store ─────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> kidStore(Authentication auth) {
        Student kid = requireKid(auth);
        return storePage(kid);
    }

    @Transactional
    public Map<String, Object> addWish(WishRequest req, Authentication auth) {
        Student kid = requireKid(auth);
        String title = cleanTitle(req == null ? null : req.title(), "Say what you'd like.");
        long open = parentRewardRepository.findByStudentIdAndStatus(kid.getId(), "WISH").size();
        if (open >= MAX_OPEN_WISHES) {
            throw FamilyException.badRequest("You have " + MAX_OPEN_WISHES
                    + " wishes waiting. Wait for your parent to look at them first.");
        }
        Parent parent = kid.getParents().stream()
                .filter(p -> p.getTenantId().equals(kid.getTenantId())).findFirst()
                .orElseThrow(() -> FamilyException.forbidden("No parent on this account."));

        ParentReward wish = new ParentReward();
        wish.setId(UUID.randomUUID());
        wish.setTenantId(kid.getTenantId());
        wish.setAcademicYearId(kid.getAcademicYearId());
        wish.setParent(parent);
        wish.setStudent(kid);
        wish.setRewardTitle(title);
        wish.setEmoji(cleanEmoji(req.emoji()));
        wish.setXpCost(0);
        wish.setStatus("WISH");
        wish.setRequestedByChild(true);
        wish.setCreatedAt(Instant.now());
        parentRewardRepository.save(wish);
        return storeView(wish, facts(kid).balance);
    }

    /**
     * Buys a store item with the child's balance: parent XP first, then any
     * school XP. A one-off item moves to CLAIMED; a repeatable one stays in the
     * store and the purchase is recorded as a new CLAIMED row.
     */
    @Transactional
    public Map<String, Object> buy(UUID itemId, Authentication auth) {
        Student kid = requireKid(auth);
        ParentReward item = requireKidsItem(kid, itemId);
        if (!"AVAILABLE".equals(item.getStatus())) {
            throw FamilyException.conflict("That isn't in the store any more.");
        }
        int cost = item.getXpCost() == null ? 0 : item.getXpCost();
        if (cost < 1) {
            throw FamilyException.conflict("That item has no price yet.");
        }
        StudentMetric metric = metricFor(kid);
        int parentXp = nz(metric.getParentXp());
        int schoolXp = nz(metric.getSchoolXp());
        int available = spendable(kid, metric);
        if (available < cost) {
            throw FamilyException.conflict("You need " + (cost - available) + " more XP for that.");
        }
        if (parentXp >= cost) {
            metric.setParentXp(parentXp - cost);
        } else {
            metric.setParentXp(0);
            metric.setSchoolXp(schoolXp - (cost - parentXp));
        }
        studentMetricRepository.save(metric);

        ParentReward bought;
        if (item.isRepeatable()) {
            bought = new ParentReward();
            bought.setId(UUID.randomUUID());
            bought.setTenantId(item.getTenantId());
            bought.setAcademicYearId(item.getAcademicYearId());
            bought.setParent(item.getParent());
            bought.setStudent(kid);
            bought.setRewardTitle(item.getRewardTitle());
            bought.setEmoji(item.getEmoji());
            bought.setXpCost(cost);
            bought.setRepeatable(false);
        } else {
            bought = item;
            if (item.getId().equals(kid.getGoalRewardId())) {
                kid.setGoalRewardId(null);
                studentRepository.save(kid);
            }
        }
        bought.setStatus("CLAIMED_AWAITING_DELIVERY");
        bought.setCreatedAt(Instant.now());
        parentRewardRepository.save(bought);

        int balance = spendable(kid, metric);
        Map<String, Object> m = new HashMap<>();
        m.put("item", storeView(bought, balance));
        m.put("balance", balance);
        return m;
    }

    // ─── Parent: store ──────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> parentStore(UUID studentId, Authentication auth) {
        return storePage(requireOwnChild(auth, studentId));
    }

    /** Adds an item to one child's store, or to every child's when no child is named. */
    @Transactional
    public Map<String, Object> addItem(StoreItemRequest req, Authentication auth) {
        Parent parent = requireParent(auth);
        if (req == null) throw FamilyException.badRequest("Describe the item.");
        String title = cleanTitle(req.title(), "Give the item a name.");
        int cost = requireCost(req.xpCost());
        List<Student> targets = req.studentId() == null
                ? children(parent)
                : List.of(requireOwnChild(auth, req.studentId()));
        if (targets.isEmpty()) throw FamilyException.badRequest("Add a child first.");
        for (Student s : targets) {
            ParentReward item = new ParentReward();
            item.setId(UUID.randomUUID());
            item.setTenantId(s.getTenantId());
            item.setAcademicYearId(s.getAcademicYearId());
            item.setParent(parent);
            item.setStudent(s);
            item.setRewardTitle(title);
            item.setEmoji(cleanEmoji(req.emoji()));
            item.setXpCost(cost);
            item.setRepeatable(Boolean.TRUE.equals(req.repeatable()));
            item.setStatus("AVAILABLE");
            item.setCreatedAt(Instant.now());
            parentRewardRepository.save(item);
        }
        return Map.of("added", targets.size());
    }

    /** Approves a child's wish at the price the parent sets. */
    @Transactional
    public Map<String, Object> price(UUID itemId, PriceRequest req, Authentication auth) {
        ParentReward item = requireParentsItem(auth, itemId);
        if (!"WISH".equals(item.getStatus())) {
            throw FamilyException.conflict("That wish has already been answered.");
        }
        item.setXpCost(requireCost(req == null ? null : req.xpCost()));
        item.setRepeatable(req != null && Boolean.TRUE.equals(req.repeatable()));
        item.setStatus("AVAILABLE");
        parentRewardRepository.save(item);
        return Map.of("status", "AVAILABLE");
    }

    @Transactional
    public Map<String, Object> decline(UUID itemId, Authentication auth) {
        ParentReward item = requireParentsItem(auth, itemId);
        if (!"WISH".equals(item.getStatus())) {
            throw FamilyException.conflict("That wish has already been answered.");
        }
        item.setStatus("DECLINED");
        parentRewardRepository.save(item);
        return Map.of("status", "DECLINED");
    }

    @Transactional
    public Map<String, Object> archive(UUID itemId, Authentication auth) {
        ParentReward item = requireParentsItem(auth, itemId);
        if (!"AVAILABLE".equals(item.getStatus())) {
            throw FamilyException.conflict("Only items in the store can be taken out.");
        }
        item.setStatus("ARCHIVED");
        parentRewardRepository.save(item);
        Student s = item.getStudent();
        if (item.getId().equals(s.getGoalRewardId())) {
            s.setGoalRewardId(null);
            studentRepository.save(s);
        }
        return Map.of("status", "ARCHIVED");
    }

    @Transactional
    public Map<String, Object> markGiven(UUID itemId, Authentication auth) {
        ParentReward item = requireParentsItem(auth, itemId);
        if (!"CLAIMED_AWAITING_DELIVERY".equals(item.getStatus())) {
            throw FamilyException.conflict("That hasn't been bought, or was already given.");
        }
        item.setStatus("DELIVERED");
        parentRewardRepository.save(item);
        return Map.of("status", "DELIVERED");
    }

    /** One line per child for the parent's home and children list. */
    @Transactional(readOnly = true)
    public Map<String, Object> summary(Student kid) {
        return summary(kid, facts(kid));
    }

    Map<String, Object> summary(Student kid, Facts f) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("avatar", avatarFor(kid).emoji());
        m.put("level", levelInfo(f.lifetimeXp));
        m.put("balance", f.balance);
        m.put("streak", currentStreak(f.days, today()));
        m.put("questsDone", f.questsDone);
        m.put("waitingQuests", f.quests.stream().filter(q -> isAwaiting(q.getStatus())).count());
        m.put("openQuests", f.quests.stream().filter(q -> "PENDING".equals(q.getStatus())).count());
        m.put("wishes", f.rewards.stream().filter(r -> "WISH".equals(r.getStatus())).count());
        m.put("toHandOver", f.rewards.stream().filter(r -> "CLAIMED_AWAITING_DELIVERY".equals(r.getStatus())).count());
        m.put("activeToday", f.days.contains(today()));
        m.put("volunteerToReview", f.volunteer.stream().filter(v -> "SUBMITTED".equals(v.getStatus())).count());
        return m;
    }

    /** XP earned so far: what a family child's level is made of. */
    public int lifetimeXp(UUID studentId) {
        return parentQuestRepository.findByStudentIdAndStatus(studentId, "APPROVED").stream()
                .mapToInt(q -> nz(q.getXpBounty())).sum();
    }

    // ─── Internals ──────────────────────────────────────────────────────────

    /** Everything the views are built from, loaded once per request. */
    record Facts(List<ParentQuest> quests, List<ParentReward> rewards, Set<LocalDate> days,
                         int lifetimeXp, int balance, int questsDone, List<VolunteerTask> volunteer) {}

    Facts facts(Student kid) {
        List<ParentQuest> quests = parentQuestRepository.findByStudentId(kid.getId());
        List<ParentReward> rewards = parentRewardRepository.findByStudentId(kid.getId());
        Set<LocalDate> days = activityRepository.findByStudentIdAndTenantIdOrderByDayDesc(kid.getId(), kid.getTenantId())
                .stream().map(StudentActivityDay::getDay).collect(Collectors.toCollection(HashSet::new));
        int lifetime = quests.stream().filter(q -> "APPROVED".equals(q.getStatus())).mapToInt(q -> nz(q.getXpBounty())).sum();
        int questsDone = (int) quests.stream().filter(q -> "APPROVED".equals(q.getStatus())).count();
        StudentMetric metric = studentMetricRepository.findByStudentId(kid.getId()).orElse(null);
        int balance = spendable(kid, metric);
        List<VolunteerTask> volunteer = volunteerTasks == null ? List.of()
                : volunteerTasks.findByStudentIdAndTenantIdOrderByCreatedAtDesc(kid.getId(), kid.getTenantId());
        return new Facts(quests, rewards, days, lifetime, balance, questsDone, volunteer);
    }

    private boolean checkIn(Student kid) {
        LocalDate today = today();
        if (activityRepository.existsByStudentIdAndDay(kid.getId(), today)) {
            return false;
        }
        StudentActivityDay day = new StudentActivityDay();
        day.setId(UUID.randomUUID());
        day.setTenantId(kid.getTenantId());
        day.setAcademicYearId(kid.getAcademicYearId());
        day.setStudentId(kid.getId());
        day.setDay(today);
        activityRepository.save(day);

        Set<LocalDate> days = new HashSet<>();
        activityRepository.findByStudentIdAndTenantIdOrderByDayDesc(kid.getId(), kid.getTenantId())
                .forEach(d -> days.add(d.getDay()));
        days.add(today);
        StudentMetric metric = metricFor(kid);
        metric.setActiveStreak(currentStreak(days, today));
        studentMetricRepository.save(metric);
        return true;
    }

    private Map<String, Object> profile(Student kid) {
        Facts f = facts(kid);
        int level = level(f.lifetimeXp);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("child", childInfo(kid));
        m.put("level", levelInfo(f.lifetimeXp));
        m.put("balance", f.balance);
        m.put("streak", streakInfo(f));

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("questsDone", f.questsDone);
        stats.put("xpEarned", f.lifetimeXp);
        stats.put("rewardsClaimed", rewardsClaimed(f));
        stats.put("wishesMade", f.rewards.stream().filter(ParentReward::isRequestedByChild).count());
        stats.put("activeDays", f.days.size());
        m.put("stats", stats);

        m.put("badges", badges(f));

        // Five weeks ending this week, Monday first: the calendar grid.
        LocalDate today = today();
        LocalDate start = today.with(DayOfWeek.MONDAY).minusWeeks(4);
        Map<LocalDate, Integer> xpByDay = xpByDay(f.quests);
        List<Map<String, Object>> calendar = new ArrayList<>();
        for (LocalDate d = start; !d.isAfter(start.plusDays(34)); d = d.plusDays(1)) {
            Map<String, Object> cell = new HashMap<>();
            cell.put("date", d.toString());
            cell.put("day", d.getDayOfMonth());
            cell.put("active", f.days.contains(d));
            cell.put("xp", xpByDay.getOrDefault(d, 0));
            cell.put("future", d.isAfter(today));
            cell.put("today", d.equals(today));
            calendar.add(cell);
        }
        m.put("calendar", calendar);

        List<Map<String, Object>> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            week.add(Map.of("date", d.toString(),
                    "label", d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH),
                    "xp", xpByDay.getOrDefault(d, 0)));
        }
        m.put("week", week);

        m.put("avatars", AVATARS.stream().map(a -> avatarView(a, level)).toList());
        m.put("goal", goalInfo(kid, f.rewards, f.balance));
        return m;
    }

    static Map<LocalDate, Integer> xpByDay(List<ParentQuest> quests) {
        Map<LocalDate, Integer> xp = new HashMap<>();
        for (ParentQuest q : quests) {
            if ("APPROVED".equals(q.getStatus()) && q.getApprovedAt() != null) {
                xp.merge(q.getApprovedAt().atZone(ZONE).toLocalDate(), nz(q.getXpBounty()), Integer::sum);
            }
        }
        return xp;
    }

    private static long rewardsClaimed(Facts f) {
        return f.rewards.stream().filter(r -> "CLAIMED_AWAITING_DELIVERY".equals(r.getStatus())
                || "DELIVERED".equals(r.getStatus())).count();
    }

    private List<Map<String, Object>> badges(Facts f) {
        int level = level(f.lifetimeXp);
        int best = bestStreak(f.days);
        long claimed = rewardsClaimed(f);
        long wishes = f.rewards.stream().filter(ParentReward::isRequestedByChild).count();
        List<Map<String, Object>> list = new ArrayList<>();
        list.add(badge("first_quest", "🌱", "First quest", "Finish your first quest", f.questsDone, 1));
        list.add(badge("quests_10", "⭐", "Quest star", "Finish 10 quests", f.questsDone, 10));
        list.add(badge("quests_50", "🏆", "Quest legend", "Finish 50 quests", f.questsDone, 50));
        list.add(badge("streak_3", "🔥", "On fire", "Open ACADIA 3 days in a row", best, 3));
        list.add(badge("streak_7", "⚡", "Week warrior", "A 7-day streak", best, 7));
        list.add(badge("streak_30", "👑", "Unstoppable", "A 30-day streak", best, 30));
        list.add(badge("level_2", "🎈", "Level up", "Reach level 2", level, 2));
        list.add(badge("level_5", "🚀", "Rocket", "Reach level 5", level, 5));
        list.add(badge("level_10", "🌟", "Superstar", "Reach level 10", level, 10));
        list.add(badge("first_reward", "🎁", "Treat yourself", "Buy something from the store", (int) claimed, 1));
        list.add(badge("wish_maker", "💭", "Wish maker", "Add a wish to the store", (int) wishes, 1));
        list.add(badge("saver", "💰", "Saver", "Have 500 XP to spend", f.balance, 500));
        int helped = (int) f.volunteer.stream().filter(v -> "REWARDED".equals(v.getStatus())).count();
        list.add(badge("helping_hand", "🙋", "Helping hand", "Get a volunteer task rewarded", helped, 1));
        list.add(badge("super_helper", "🦸", "Super helper", "10 volunteer tasks rewarded", helped, 10));
        return list;
    }

    private static Map<String, Object> badge(String key, String emoji, String title, String how, int value, int target) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("key", key);
        b.put("emoji", emoji);
        b.put("title", title);
        b.put("how", how);
        b.put("progress", Math.min(value, target));
        b.put("target", target);
        b.put("unlocked", value >= target);
        return b;
    }

    private static Map<String, Object> badgeSummary(List<Map<String, Object>> badges) {
        List<Map<String, Object>> unlocked = badges.stream().filter(b -> Boolean.TRUE.equals(b.get("unlocked"))).toList();
        Map<String, Object> next = badges.stream().filter(b -> !Boolean.TRUE.equals(b.get("unlocked")))
                .max(Comparator.comparingDouble(b -> ((Integer) b.get("progress")) / (double) (Integer) b.get("target")))
                .orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("unlocked", unlocked.size());
        m.put("total", badges.size());
        m.put("keys", unlocked.stream().map(b -> b.get("key")).toList());
        m.put("recent", unlocked.size() <= 4 ? unlocked : unlocked.subList(unlocked.size() - 4, unlocked.size()));
        m.put("next", next);
        return m;
    }

    private Map<String, Object> streakInfo(Facts f) {
        Map<String, Object> m = new LinkedHashMap<>();
        LocalDate today = today();
        m.put("current", currentStreak(f.days, today));
        m.put("best", bestStreak(f.days));
        m.put("activeToday", f.days.contains(today));
        // The last seven days, oldest first, for the row of flames.
        List<Boolean> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) week.add(f.days.contains(today.minusDays(i)));
        m.put("lastSeven", week);
        return m;
    }

    static int currentStreak(Set<LocalDate> days, LocalDate today) {
        LocalDate d = days.contains(today) ? today : today.minusDays(1);
        int n = 0;
        while (days.contains(d)) {
            n++;
            d = d.minusDays(1);
        }
        return n;
    }

    static int bestStreak(Set<LocalDate> days) {
        int best = 0;
        for (LocalDate d : days) {
            if (days.contains(d.minusDays(1))) continue;
            int n = 0;
            LocalDate x = d;
            while (days.contains(x)) {
                n++;
                x = x.plusDays(1);
            }
            best = Math.max(best, n);
        }
        return best;
    }

    public static int level(int lifetimeXp) {
        return lifetimeXp / XP_PER_LEVEL + 1;
    }

    private static Map<String, Object> levelInfo(int lifetimeXp) {
        Map<String, Object> m = new LinkedHashMap<>();
        int into = lifetimeXp % XP_PER_LEVEL;
        m.put("level", level(lifetimeXp));
        m.put("lifetimeXp", lifetimeXp);
        m.put("progress", into * 100 / XP_PER_LEVEL);
        m.put("intoLevel", into);
        m.put("toNext", XP_PER_LEVEL - into);
        m.put("perLevel", XP_PER_LEVEL);
        return m;
    }

    Map<String, Object> childInfo(Student kid) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", kid.getId());
        m.put("firstName", kid.getFirstName());
        m.put("lastName", kid.getLastName());
        m.put("gradeName", kid.getClassSection() == null ? null : kid.getClassSection().getGradeName());
        Avatar a = avatarFor(kid);
        m.put("avatar", a.emoji());
        m.put("avatarKey", a.key());
        return m;
    }

    private static Avatar avatarFor(Student kid) {
        return AVATARS.stream().filter(a -> a.key().equals(kid.getAvatarKey())).findFirst().orElse(AVATARS.get(0));
    }

    private static Map<String, Object> avatarView(Avatar a, int level) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", a.key());
        m.put("emoji", a.emoji());
        m.put("label", a.label());
        m.put("unlockLevel", a.unlockLevel());
        m.put("unlocked", level >= a.unlockLevel());
        return m;
    }

    Map<String, Object> goalInfo(Student kid, List<ParentReward> rewards, int balance) {
        if (kid.getGoalRewardId() == null) return null;
        ParentReward item = rewards.stream().filter(r -> r.getId().equals(kid.getGoalRewardId())
                && "AVAILABLE".equals(r.getStatus())).findFirst().orElse(null);
        if (item == null) return null;
        Map<String, Object> m = storeView(item, balance);
        int cost = Math.max(1, nz(item.getXpCost()));
        m.put("progress", Math.min(100, balance * 100 / cost));
        return m;
    }

    private static Map<String, Object> storeView(ParentReward r, int balance) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("title", r.getRewardTitle());
        m.put("emoji", r.getEmoji() == null || r.getEmoji().isBlank() ? "🎁" : r.getEmoji());
        m.put("xpCost", nz(r.getXpCost()));
        m.put("status", r.getStatus());
        m.put("repeatable", r.isRepeatable());
        m.put("requestedByChild", r.isRequestedByChild());
        m.put("affordable", nz(r.getXpCost()) > 0 && balance >= nz(r.getXpCost()));
        m.put("needed", Math.max(0, nz(r.getXpCost()) - balance));
        return m;
    }

    private static Map<String, Object> questView(ParentQuest q) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", q.getId());
        m.put("title", q.getTaskDescription());
        m.put("xp", nz(q.getXpBounty()));
        m.put("status", q.getStatus());
        return m;
    }

    private Map<String, Object> storePage(Student kid) {
        Facts f = facts(kid);
        Comparator<ParentReward> newest = Comparator.comparing(ParentReward::getCreatedAt,
                Comparator.nullsLast(Comparator.reverseOrder()));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("child", childInfo(kid));
        m.put("balance", f.balance);
        m.put("goalId", kid.getGoalRewardId());
        m.put("items", f.rewards.stream().filter(r -> "AVAILABLE".equals(r.getStatus()))
                .sorted(Comparator.comparing(r -> nz(r.getXpCost())))
                .map(r -> storeView(r, f.balance)).toList());
        m.put("wishes", f.rewards.stream().filter(r -> "WISH".equals(r.getStatus())).sorted(newest)
                .map(r -> storeView(r, f.balance)).toList());
        m.put("claimed", f.rewards.stream().filter(r -> "CLAIMED_AWAITING_DELIVERY".equals(r.getStatus())).sorted(newest)
                .map(r -> storeView(r, f.balance)).toList());
        m.put("given", f.rewards.stream().filter(r -> "DELIVERED".equals(r.getStatus())).sorted(newest).limit(10)
                .map(r -> storeView(r, f.balance)).toList());
        m.put("declined", f.rewards.stream().filter(r -> "DECLINED".equals(r.getStatus())).sorted(newest).limit(5)
                .map(r -> storeView(r, f.balance)).toList());
        return m;
    }

    private StudentMetric metricFor(Student kid) {
        return studentMetricRepository.findByStudentId(kid.getId()).orElseGet(() -> {
            StudentMetric m = new StudentMetric();
            m.setId(UUID.randomUUID());
            m.setStudent(kid);
            m.setTenantId(kid.getTenantId());
            m.setAcademicYearId(kid.getAcademicYearId());
            m.setSchoolXp(0);
            m.setParentXp(0);
            m.setActiveStreak(0);
            return studentMetricRepository.save(m);
        });
    }

    // ─── Access ─────────────────────────────────────────────────────────────

    /** True for a family account; false for a school. */
    boolean isFamily(UUID tenantId) {
        return tenantId != null && tenantRepository.findById(tenantId).map(Tenant::isFamily).orElse(false);
    }

    /**
     * What the child can spend in their parent's store. A family child spends
     * everything they have; a school child spends only what home earned them,
     * since school points belong to the school's own rewards.
     */
    int spendable(Student kid, StudentMetric metric) {
        if (metric == null) return 0;
        return isFamily(kid.getTenantId()) ? nz(metric.getParentXp()) + nz(metric.getSchoolXp()) : nz(metric.getParentXp());
    }

    /**
     * The signed-in child. Home features work for family and school children
     * alike: a school child's parents set their home quests and store.
     */
    Student requireKid(Authentication auth) {
        return currentUserService.getCurrentStudent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a child's profile can do this."));
    }

    /** The signed-in parent, on a family account or a school's. */
    Parent requireParent(Authentication auth) {
        return currentUserService.getCurrentParent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a parent can do this."));
    }

    List<Student> children(Parent parent) {
        return studentRepository.findByParentsContaining(parent).stream()
                .filter(s -> s.getTenantId().equals(parent.getTenantId())).toList();
    }

    Student requireOwnChild(Authentication auth, UUID studentId) {
        Parent parent = requireParent(auth);
        return children(parent).stream().filter(s -> s.getId().equals(studentId)).findFirst()
                .orElseThrow(() -> FamilyException.forbidden("That child isn't on your account."));
    }

    private ParentReward requireKidsItem(Student kid, UUID itemId) {
        ParentReward item = parentRewardRepository.findByIdAndTenantId(itemId, kid.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That item isn't in your store."));
        if (item.getStudent() == null || !item.getStudent().getId().equals(kid.getId())) {
            throw FamilyException.forbidden("That item isn't in your store.");
        }
        return item;
    }

    private ParentReward requireParentsItem(Authentication auth, UUID itemId) {
        Parent parent = requireParent(auth);
        ParentReward item = parentRewardRepository.findByIdAndTenantId(itemId, parent.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("That item isn't in your family's store."));
        if (item.getStudent() == null || !item.getStudent().getParents().contains(parent)) {
            throw FamilyException.forbidden("That item isn't in your family's store.");
        }
        return item;
    }

    // ─── Small helpers ──────────────────────────────────────────────────────

    static LocalDate today() {
        return LocalDate.now(ZONE);
    }

    static boolean isAwaiting(String status) {
        return "COMPLETED_AWAITING_APPROVAL".equals(status) || "AWAITING_APPROVAL".equals(status);
    }

    private static int requireCost(Integer cost) {
        if (cost == null || cost < 1 || cost > MAX_STORE_COST) {
            throw FamilyException.badRequest("Set a price between 1 and " + MAX_STORE_COST + " XP.");
        }
        return cost;
    }

    static String cleanTitle(String raw, String message) {
        String t = raw == null ? "" : raw.trim();
        if (t.isEmpty() || t.length() > 60) {
            throw FamilyException.badRequest(t.isEmpty() ? message : "Keep it to 60 characters.");
        }
        return t;
    }

    /** One emoji, or nothing: the tile shows a gift when there is none. */
    static String cleanEmoji(String raw) {
        if (raw == null) return null;
        String e = raw.trim();
        if (e.isEmpty() || e.length() > 16 || e.codePoints().anyMatch(Character::isLetterOrDigit)) {
            return null;
        }
        return e;
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
