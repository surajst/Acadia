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
import com.concept.parent.app.AssignQuestRequest;
import com.concept.parent.app.ParentException;
import com.concept.parent.app.ParentService;
import com.concept.student.app.StudentService;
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
    @Autowired private ParentService parentService;
    @Autowired private StudentService studentService;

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

    @Test
    void theParentChangesADailyQuestAndTheNewXpPays() {
        UUID id = create(21, 100);
        Map<String, Object> v = daily.edit(id, new DailyQuestService.EditRequest("Read 30 pages", 15, 300), parent);
        assertEquals("Read 30 pages", v.get("title"));
        assertEquals(15, v.get("xpPerDay"));
        assertEquals(300, v.get("bonusXp"));
        daily.tickToday(id, kid);
        int before = balance();
        daily.review(waitingDayId(), new DailyQuestService.Review(true), parent);
        assertEquals(before + 15, balance());

        // Out of range, another family, or after it has ended: refused.
        assertThrows(FamilyException.class, () -> daily.edit(id, new DailyQuestService.EditRequest(null, 0, null), parent));
        String email = "other" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Ravi Rao", email, "correct-horse", "1111", true));
        Authentication other = as(email, "PARENT");
        assertThrows(FamilyException.class, () -> daily.edit(id, new DailyQuestService.EditRequest("Mine now", 20, null), other));
        daily.stop(id, parent);
        assertThrows(FamilyException.class, () -> daily.edit(id, new DailyQuestService.EditRequest("Read", 10, null), parent));
    }

    @Test
    void aOneOffQuestCanBeChangedUntilItIsApproved() {
        AssignQuestRequest req = new AssignQuestRequest();
        req.setStudentId(kidId);
        req.setTitle("Make your bed");
        req.setXpReward(20);
        UUID questId = (UUID) parentService.assignQuestApi(req, parent).get("questId");

        Map<String, Object> edited = parentService.editQuestApi(questId, "Make your bed neatly", 35, parent);
        assertEquals(35, edited.get("xpReward"));
        assertThrows(ParentException.class, () -> parentService.editQuestApi(questId, "Make your bed", 0, parent));
        assertThrows(ParentException.class, () -> parentService.editQuestApi(questId, " ", 20, parent));

        // Still changeable while it waits for approval; the approval pays the new XP.
        studentService.claimQuestApi(questId, kid);
        parentService.editQuestApi(questId, "Make your bed neatly", 40, parent);
        int before = balance();
        parentService.approveQuestApi(questId, parent);
        assertEquals(before + 40, balance());

        // Once paid, it stays as it was.
        assertThrows(ParentException.class, () -> parentService.editQuestApi(questId, "Make your bed", 500, parent));
    }

    @Test
    void theChildSkipsADayWithinTheWeeksAllowance() {
        UUID id = create(21, 100);   // restarts on misses, 1 allowed a week
        Map<String, Object> before = daily.mine(kid).get(0);
        int left = (Integer) before.get("skipsLeftThisWeek");
        org.junit.jupiter.api.Assumptions.assumeTrue(left == 1, "no misses yet this week");

        Map<String, Object> v = daily.skipToday(id, kid);
        assertEquals("SKIPPED", v.get("today"));
        assertEquals(1, v.get("skipped"));
        assertEquals(0, v.get("skipsLeftThisWeek"));
        assertEquals(false, v.get("canTick"));
        assertEquals(false, v.get("canSkip"));
        assertEquals(0, insights.inbox(parent).get("total"), "a skip isn't something for the parent to approve");

        // Not twice, and no tick after a skip.
        assertThrows(FamilyException.class, () -> daily.skipToday(id, kid));
        assertThrows(FamilyException.class, () -> daily.tickToday(id, kid));
    }

    @Test
    void noSkipLeftMeansNoSkip() {
        UUID id = (UUID) daily.create(new DailyQuestService.CreateRequest(kidId, "Practise piano", "🎹", 10, 14, 0, true, 0), parent)
                .get(0).get("id");
        assertEquals(false, daily.mine(kid).stream().filter(q -> id.equals(q.get("id"))).findFirst().orElseThrow().get("canSkip"));
        assertThrows(FamilyException.class, () -> daily.skipToday(id, kid));

        // Without the restart rule there's no limit, and skips are still counted.
        UUID free = (UUID) daily.create(new DailyQuestService.CreateRequest(kidId, "Read", "📚", 10, null, 0, false, 0), parent)
                .get(0).get("id");
        Map<String, Object> v = daily.skipToday(free, kid);
        assertEquals(null, v.get("skipsLeftThisWeek"));
        assertEquals(1, v.get("skipped"));
    }
}
