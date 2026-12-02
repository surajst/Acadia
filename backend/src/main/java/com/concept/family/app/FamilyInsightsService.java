package com.concept.family.app;

import com.concept.family.app.FamilyEngagementService.Facts;
import com.concept.family.app.InterestClassifier.Area;
import com.concept.family.data.VolunteerTask;
import com.concept.parent.data.ParentQuest;
import com.concept.parent.data.ParentReward;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * What a family parent needs to see at a glance: everything waiting for them
 * across all their children (the "Needs you" inbox), each child's week, and
 * what each child seems to enjoy (their areas of interest).
 */
@Service
public class FamilyInsightsService {

    /** Something a child did themselves says more about their interests than a quest a parent set. */
    static final int WEIGHT_SET_BY_PARENT = 1;
    static final int WEIGHT_CHILD_CHOSE = 2;
    /** Volunteer tasks become approved quests titled "🙋 ..."; they are counted once, as volunteer tasks. */
    private static final String VOLUNTEER_QUEST_PREFIX = "🙋 ";

    private final FamilyEngagementService engagement;
    private final FamilyVolunteerService volunteer;
    private final DailyQuestService daily;

    public FamilyInsightsService(FamilyEngagementService engagement, FamilyVolunteerService volunteer,
                                 DailyQuestService daily) {
        this.engagement = engagement;
        this.volunteer = volunteer;
        this.daily = daily;
    }

    // ─── Needs you ──────────────────────────────────────────────────────────

    /**
     * Everything waiting for the parent, for every child, oldest first within
     * each kind: quests to approve, help to reward, rewards to hand over, wishes
     * to price. Each item carries what the app needs to act on it in one tap.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> inbox(Authentication auth) {
        Parent parent = engagement.requireFamilyParent(auth);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Student kid : engagement.children(parent)) {
            Facts f = engagement.facts(kid);
            Map<String, Object> child = engagement.childInfo(kid);
            for (ParentQuest q : f.quests()) {
                if (FamilyEngagementService.isAwaiting(q.getStatus())) {
                    Map<String, Object> m = item("QUEST", q.getId(), child, q.getCreatedAt());
                    m.put("title", q.getTaskDescription());
                    m.put("xp", nz(q.getXpBounty()));
                    items.add(m);
                }
            }
            for (Map<String, Object> d : daily.waiting(kid)) {
                String at = (String) d.get("at");
                Map<String, Object> m = item("DAILY", (UUID) d.get("dayId"), child, at == null ? null : Instant.parse(at));
                m.put("title", d.get("title"));
                m.put("emoji", d.get("emoji"));
                m.put("xp", d.get("xp"));
                m.put("date", d.get("date"));
                m.put("dayNumber", d.get("dayNumber"));
                m.put("targetDays", d.get("targetDays"));
                items.add(m);
            }
            for (VolunteerTask t : f.volunteer()) {
                if ("SUBMITTED".equals(t.getStatus())) {
                    Map<String, Object> m = item("HELPED", t.getId(), child, t.getCreatedAt());
                    Map<String, Object> v = volunteer.view(t);
                    m.put("title", t.getTitle());
                    m.put("emoji", v.get("emoji"));
                    m.put("note", t.getNote());
                    m.put("photoThumb", v.get("photoThumb"));
                    items.add(m);
                }
            }
            for (ParentReward r : f.rewards()) {
                if ("CLAIMED_AWAITING_DELIVERY".equals(r.getStatus()) || "WISH".equals(r.getStatus())) {
                    boolean wish = "WISH".equals(r.getStatus());
                    Map<String, Object> m = item(wish ? "WISH" : "HAND_OVER", r.getId(), child, r.getCreatedAt());
                    m.put("title", r.getRewardTitle());
                    m.put("emoji", r.getEmoji() == null || r.getEmoji().isBlank() ? "🎁" : r.getEmoji());
                    m.put("xp", nz(r.getXpCost()));
                    items.add(m);
                }
            }
        }
        List<String> order = List.of("QUEST", "DAILY", "HELPED", "HAND_OVER", "WISH");
        items.sort(Comparator.<Map<String, Object>>comparingInt(m -> order.indexOf((String) m.get("kind")))
                .thenComparing(m -> (String) m.get("at"), Comparator.nullsLast(Comparator.naturalOrder())));
        Map<String, Object> counts = new LinkedHashMap<>();
        for (String k : order) counts.put(k, items.stream().filter(m -> k.equals(m.get("kind"))).count());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", items.size());
        out.put("counts", counts);
        out.put("items", items);
        return out;
    }

    private static Map<String, Object> item(String kind, UUID id, Map<String, Object> child, Instant at) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", kind);
        m.put("id", id);
        m.put("childId", child.get("id"));
        m.put("childName", child.get("firstName"));
        m.put("childAvatar", child.get("avatar"));
        m.put("at", at == null ? null : at.toString());
        return m;
    }

    // ─── Week and interests on the child cards ──────────────────────────────

    /** A child's card on the parent's home: the summary plus their week, goal and top interests. */
    @Transactional(readOnly = true)
    public Map<String, Object> card(Student kid) {
        Facts f = engagement.facts(kid);
        Map<String, Object> m = new LinkedHashMap<>(engagement.summary(kid, f));
        m.putAll(cardExtras(kid, f));
        m.put("dailyToReview", daily.waiting(kid).size());
        return m;
    }

    /** Added to each child's summary: their last seven days, their goal, and their top interests. */
    Map<String, Object> cardExtras(Student kid, Facts f) {
        LocalDate today = FamilyEngagementService.today();
        Map<LocalDate, Integer> xp = FamilyEngagementService.xpByDay(f.quests());
        List<Map<String, Object>> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            Map<String, Object> day = new LinkedHashMap<>();
            day.put("label", d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH).substring(0, 1));
            day.put("xp", xp.getOrDefault(d, 0));
            day.put("active", f.days().contains(d));
            day.put("today", i == 0);
            week.add(day);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("week", week);
        m.put("weekXp", week.stream().mapToInt(d -> (Integer) d.get("xp")).sum());
        m.put("goal", engagement.goalInfo(kid, f.rewards(), f.balance()));
        m.put("interests", scores(f).stream().limit(3).map(s -> Map.of(
                "key", s.area.key(), "label", s.area.label(), "emoji", s.area.emoji())).toList());
        return m;
    }

    // ─── Interests page ─────────────────────────────────────────────────────

    /**
     * What a child seems drawn to, from everything they have done or asked for:
     * quests finished (set by the parent), and -- counted double because the
     * child chose them -- the helpful things they did on their own, the wishes
     * they made and the rewards they bought.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> interests(UUID studentId, Authentication auth) {
        Student kid = engagement.requireOwnChild(auth, studentId);
        Facts f = engagement.facts(kid);
        List<Score> scores = scores(f);
        int total = scores.stream().mapToInt(s -> s.points).sum();

        List<Map<String, Object>> areas = new ArrayList<>();
        for (Score s : scores) {
            Map<String, Object> a = new LinkedHashMap<>();
            a.put("key", s.area.key());
            a.put("label", s.area.label());
            a.put("emoji", s.area.emoji());
            a.put("points", s.points);
            a.put("share", total == 0 ? 0 : Math.round(s.points * 100f / total));
            a.put("done", s.done);
            a.put("chose", s.chose);
            a.put("examples", s.examples);
            areas.add(a);
        }

        // Ideas for the top two areas, skipping any quest the child already has open.
        List<String> open = f.quests().stream().filter(q -> "PENDING".equals(q.getStatus()))
                .map(q -> q.getTaskDescription().toLowerCase(Locale.ROOT)).toList();
        List<Map<String, Object>> ideas = new ArrayList<>();
        for (Score s : scores.stream().limit(2).toList()) {
            for (InterestClassifier.Idea idea : s.area.ideas()) {
                if (open.contains(idea.title().toLowerCase(Locale.ROOT))) continue;
                ideas.add(Map.of("title", idea.title(), "xp", idea.xp(),
                        "area", s.area.label(), "emoji", s.area.emoji()));
            }
        }

        // Areas the child has not touched yet: something to try.
        List<Map<String, Object>> untried = InterestClassifier.AREAS.stream()
                .filter(a -> scores.stream().noneMatch(s -> s.area == a))
                .map(a -> Map.<String, Object>of("key", a.key(), "label", a.label(), "emoji", a.emoji(),
                        "idea", Map.of("title", a.ideas().get(0).title(), "xp", a.ideas().get(0).xp())))
                .toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("child", engagement.childInfo(kid));
        out.put("signals", countSignals(f));
        out.put("areas", areas);
        out.put("ideas", ideas);
        out.put("untried", untried);
        return out;
    }

    /** How many things the page was worked out from, so the parent knows how much to trust it. */
    private static int countSignals(Facts f) {
        int n = 0;
        for (ParentQuest q : f.quests()) if (countsAsDone(q)) n++;
        n += f.volunteer().size();
        for (ParentReward r : f.rewards()) if (r.isRequestedByChild() || bought(r)) n++;
        return n;
    }

    private static final class Score {
        final Area area;
        int points;
        int done;
        int chose;
        final List<String> examples = new ArrayList<>();
        Score(Area area) { this.area = area; }
    }

    private static List<Score> scores(Facts f) {
        Map<String, Score> byKey = new LinkedHashMap<>();
        for (ParentQuest q : f.quests()) {
            if (countsAsDone(q)) add(byKey, q.getTaskDescription(), WEIGHT_SET_BY_PARENT, false);
        }
        for (VolunteerTask t : f.volunteer()) {
            add(byKey, t.getTitle() + " " + (t.getNote() == null ? "" : t.getNote()), WEIGHT_CHILD_CHOSE, true, t.getTitle());
        }
        for (ParentReward r : f.rewards()) {
            if (r.isRequestedByChild() || bought(r)) add(byKey, r.getRewardTitle(), WEIGHT_CHILD_CHOSE, true);
        }
        return byKey.values().stream()
                .sorted(Comparator.comparingInt((Score s) -> s.points).reversed()
                        .thenComparing(s -> InterestClassifier.AREAS.indexOf(s.area)))
                .toList();
    }

    private static boolean countsAsDone(ParentQuest q) {
        // Bonuses repeat a quest's title without being something else the child did.
        return "APPROVED".equals(q.getStatus()) && q.getTaskDescription() != null
                && !q.getTaskDescription().startsWith(VOLUNTEER_QUEST_PREFIX)
                && !q.getTaskDescription().startsWith(DailyQuestService.BONUS_PREFIX);
    }

    private static boolean bought(ParentReward r) {
        return "CLAIMED_AWAITING_DELIVERY".equals(r.getStatus()) || "DELIVERED".equals(r.getStatus());
    }

    private static void add(Map<String, Score> byKey, String text, int weight, boolean chose) {
        add(byKey, text, weight, chose, text);
    }

    private static void add(Map<String, Score> byKey, String text, int weight, boolean chose, String shown) {
        for (Area a : InterestClassifier.classify(text)) {
            Score s = byKey.computeIfAbsent(a.key(), k -> new Score(a));
            s.points += weight;
            if (chose) s.chose++; else s.done++;
            if (shown != null && s.examples.size() < 3 && !s.examples.contains(shown)) s.examples.add(shown);
        }
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
