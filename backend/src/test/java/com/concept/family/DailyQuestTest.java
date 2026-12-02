package com.concept.family;

import com.concept.family.app.DailyQuestService;
import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyInsightsService;
import com.concept.family.app.FamilyService;
import com.concept.family.data.DailyQuest;
import com.concept.family.data.DailyQuestDay;
import com.concept.family.data.DailyQuestDayRepository;
import com.concept.family.data.DailyQuestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Daily quests end to end: set, tick, approve or reject, pay, finish. */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
@SuppressWarnings("unchecked")
public class DailyQuestTest {

    @Autowired private FamilyService familyService;
    @Autowired private DailyQuestService daily;
    @Autowired private FamilyEngagementService engagement;
    @Autowired private FamilyInsightsService insights;
    @Autowired private DailyQuestRepository questRepo;
    @Autowired private DailyQuestDayRepository dayRepo;

    private Authentication parent;
    private Authentication kid;
    private UUID kidId;

    private static Authentication as(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    @BeforeEach
    void family() {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String email = "dq" + tag + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Asha Kumar", email, "correct-horse", "4321", true));
        parent = as(email, "PARENT");
        String username = "kid" + tag;
        kidId = (UUID) familyService.addChild(
                new FamilyService.ChildRequest("Aarav", null, "Class 6", username, "2468"), parent).get("id");
        kid = as(username, "STUDENT");
    }

    private UUID create(Integer days, int bonus) {
        return (UUID) daily.create(new DailyQuestService.CreateRequest(kidId, "Read 20 pages", "📚", 10, days, bonus, true, 1), parent)
                .get(0).get("id");
    }

    private UUID waitingDayId() {
        List<Map<String, Object>> items = (List<Map<String, Object>>) insights.inbox(parent).get("items");
        return (UUID) items.stream().filter(i -> "DAILY".equals(i.get("kind"))).findFirst().orElseThrow().get("id");
    }

    private int balance() {
        return (Integer) engagement.kidHome(kid).get("balance");
    }

    @Test
    void theChildTicksTodayAndTheApprovedDayPays() {
        UUID id = create(21, 200);
        Map<String, Object> v = daily.tickToday(id, kid);
        assertEquals("SUBMITTED", v.get("today"));
        assertFalse((Boolean) v.get("canTick"));
        assertThrows(FamilyException.class, () -> daily.tickToday(id, kid));

        // It waits in the parent's inbox, then pays 10 XP when approved.
        int before = balance();
        Map<String, Object> after = daily.review(waitingDayId(), new DailyQuestService.Review(true), parent);
        assertEquals(1, after.get("done"));
        assertEquals("APPROVED", after.get("today"));
        assertEquals(before + 10, balance());
        assertEquals(0, insights.inbox(parent).get("total"));
    }

    @Test
    void aRejectedTickCanBeTriedAgainTheSameDay() {
        UUID id = create(21, 0);
        daily.tickToday(id, kid);
        Map<String, Object> v = daily.review(waitingDayId(), new DailyQuestService.Review(false), parent);
        assertEquals("REJECTED", v.get("today"));
        assertEquals(0, v.get("done"));
        assertEquals("SUBMITTED", daily.tickToday(id, kid).get("today"));
    }

    @Test
    void theLastDayFinishesTheQuestAndPaysTheBonus() {
        UUID id = create(2, 200);
        // Yesterday was already done and approved.
        DailyQuest q = questRepo.findById(id).orElseThrow();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        q.setStartedOn(today.minusDays(1));
        questRepo.save(q);
        DailyQuestDay y = new DailyQuestDay();
        y.setId(UUID.randomUUID());
        y.setTenantId(q.getTenantId());
        y.setAcademicYearId(q.getAcademicYearId());
        y.setDailyQuestId(id);
        y.setStudentId(kidId);
        y.setQuestDay(today.minusDays(1));
        y.setStatus("APPROVED");
        y.setSubmittedAt(Instant.now());
        dayRepo.save(y);

        int before = balance();
        daily.tickToday(id, kid);
        Map<String, Object> v = daily.review(waitingDayId(), new DailyQuestService.Review(true), parent);
        assertEquals("COMPLETED", v.get("status"));
        assertEquals(2, v.get("done"));
        assertEquals(100, v.get("progress"));
        assertEquals(before + 10 + 200, balance());
        assertThrows(FamilyException.class, () -> daily.tickToday(id, kid));
    }

    @Test
    void aQuestCanBeSetForEveryChildAndStopped() {
        familyService.addChild(new FamilyService.ChildRequest("Meera", null, null,
                "meera" + UUID.randomUUID().toString().substring(0, 6), "1357"), parent);
        List<Map<String, Object>> made = daily.create(
                new DailyQuestService.CreateRequest(null, "Practise piano", null, 15, null, 50, false, null), parent);
        assertEquals(2, made.size());
        assertEquals(7, made.get(0).get("nextMilestone"));
        Map<String, Object> aaravs = made.stream().filter(m -> kidId.equals(m.get("studentId"))).findFirst().orElseThrow();
        assertEquals(1, daily.mine(kid).size());
        Map<String, Object> stopped = daily.stop((UUID) aaravs.get("id"), parent);
        assertEquals("STOPPED", stopped.get("status"));
        // A stopped quest leaves the child's list but stays in the parent's.
        assertTrue(daily.mine(kid).isEmpty());
        assertEquals("STOPPED", daily.forChild(kidId, parent).get(0).get("status"));
    }

    @Test
    void numbersAreChecked() {
        assertThrows(FamilyException.class, () -> daily.create(
                new DailyQuestService.CreateRequest(kidId, "Read", null, 0, 21, 0, false, 0), parent));
        assertThrows(FamilyException.class, () -> daily.create(
                new DailyQuestService.CreateRequest(kidId, "Read", null, 10, 1, 0, false, 0), parent));
        assertThrows(FamilyException.class, () -> daily.create(
                new DailyQuestService.CreateRequest(kidId, " ", null, 10, 21, 0, false, 0), parent));
    }

    @Test
    void anotherFamilyCannotSeeOrReview() {
        UUID id = create(21, 0);
        daily.tickToday(id, kid);
        UUID dayId = waitingDayId();
        String email = "other" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Ravi Rao", email, "correct-horse", "1111", true));
        Authentication other = as(email, "PARENT");
        assertThrows(FamilyException.class, () -> daily.review(dayId, new DailyQuestService.Review(true), other));
        assertThrows(FamilyException.class, () -> daily.forChild(kidId, other));
    }
}
