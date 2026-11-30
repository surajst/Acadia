package com.concept.family;

import com.concept.academics.data.StudentMetricRepository;
import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyService;
import com.concept.family.data.StudentActivityDay;
import com.concept.family.data.StudentActivityDayRepository;
import com.concept.parent.app.AssignQuestRequest;
import com.concept.parent.app.ParentService;
import com.concept.student.app.StudentService;
import com.concept.shared.data.StudentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The family store, streaks, levels, badges, avatars and goals. */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
@SuppressWarnings("unchecked")
public class FamilyEngagementTest {

    @Autowired private FamilyService familyService;
    @Autowired private FamilyEngagementService engagement;
    @Autowired private ParentService parentService;
    @Autowired private StudentService studentService;
    @Autowired private StudentRepository studentRepository;
    @Autowired private StudentMetricRepository metricRepository;
    @Autowired private StudentActivityDayRepository activityRepository;
    @Autowired private com.concept.user.MobileProfileRestController profileController;

    private Authentication parent;
    private Authentication kid;
    private UUID kidId;

    private static Authentication as(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    @BeforeEach
    void family() {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String email = "eng" + tag + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Asha Kumar", email, "correct-horse", "4321", true));
        parent = as(email, "PARENT");
        String username = "kid" + tag;
        kidId = (UUID) familyService.addChild(
                new FamilyService.ChildRequest("Aarav", null, "Class 6", username, "2468"), parent).get("id");
        kid = as(username, "STUDENT");
    }

    private void earn(int xp) {
        AssignQuestRequest q = new AssignQuestRequest();
        q.setTitle("Quest " + xp);
        q.setXpReward(xp);
        q.setStudentId(kidId);
        UUID id = (UUID) parentService.assignQuestApi(q, parent).get("questId");
        studentService.claimQuestApi(id, kid);
        parentService.approveQuestApi(id, parent);
    }

    private UUID firstStoreItem() {
        List<Map<String, Object>> items = (List<Map<String, Object>>) engagement.kidStore(kid).get("items");
        return (UUID) items.get(0).get("id");
    }

    @Test
    void aWishIsPricedByTheParentAndBoughtByTheChild() {
        Map<String, Object> wish = engagement.addWish(new FamilyEngagementService.WishRequest("Lego set", "🧱"), kid);
        assertEquals("WISH", wish.get("status"));
        assertEquals("🧱", wish.get("emoji"));
        UUID wishId = (UUID) wish.get("id");

        // Not buyable until priced.
        assertEquals(409, assertThrows(FamilyException.class, () -> engagement.buy(wishId, kid)).status());

        engagement.price(wishId, new FamilyEngagementService.PriceRequest(300, false), parent);
        earn(400);
        Map<String, Object> bought = engagement.buy(wishId, kid);
        assertEquals(100, bought.get("balance"));

        Map<String, Object> store = engagement.parentStore(kidId, parent);
        assertEquals(1, ((List<?>) store.get("claimed")).size());
        engagement.markGiven(wishId, parent);
        assertEquals(1, ((List<?>) engagement.parentStore(kidId, parent).get("given")).size());
    }

    @Test
    void finishedQuestsAreListedOnTheKidsHome() {
        earn(20);
        List<Map<String, Object>> done = (List<Map<String, Object>>) engagement.kidHome(kid).get("doneQuests");
        assertEquals(1, done.size());
        assertEquals("Quest 20", done.get(0).get("title"));
        assertEquals(20, done.get(0).get("xp"));
    }

    @Test
    void aRepeatableItemStaysInTheStoreAfterPurchase() {
        engagement.addItem(new FamilyEngagementService.StoreItemRequest(kidId, "30 min screen time", "📺", 100, true), parent);
        earn(250);
        UUID item = firstStoreItem();
        engagement.buy(item, kid);
        engagement.buy(item, kid);
        Map<String, Object> store = engagement.kidStore(kid);
        assertEquals(1, ((List<?>) store.get("items")).size());
        assertEquals(2, ((List<?>) store.get("claimed")).size());
        assertEquals(50, store.get("balance"));
        // A third is more than the balance.
        assertEquals(409, assertThrows(FamilyException.class, () -> engagement.buy(item, kid)).status());
    }

    @Test
    void spendingDoesNotLowerTheLevel() {
        engagement.addItem(new FamilyEngagementService.StoreItemRequest(kidId, "Cinema", "🎬", 500, false), parent);
        earn(600);
        assertEquals(2, ((Map<String, Object>) engagement.kidHome(kid).get("level")).get("level"));
        engagement.buy(firstStoreItem(), kid);
        Map<String, Object> home = engagement.kidHome(kid);
        assertEquals(100, home.get("balance"));
        assertEquals(2, ((Map<String, Object>) home.get("level")).get("level"));
        Map<String, Object> dash = studentService.mobileDashboard(kid);
        assertEquals(2, ((Map<String, Object>) dash.get("metrics")).get("scholarLevel"));
    }

    @Test
    void openingHomeCountsTodayOnceAndBuildsAStreak() {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        var s = studentRepository.findById(kidId).orElseThrow();
        for (int i = 1; i <= 2; i++) {
            StudentActivityDay d = new StudentActivityDay();
            d.setId(UUID.randomUUID());
            d.setTenantId(s.getTenantId());
            d.setAcademicYearId(s.getAcademicYearId());
            d.setStudentId(kidId);
            d.setDay(today.minusDays(i));
            activityRepository.save(d);
        }
        Map<String, Object> first = engagement.kidHome(kid);
        Map<String, Object> streak = (Map<String, Object>) first.get("streak");
        assertEquals(3, streak.get("current"));
        assertEquals(Boolean.TRUE, streak.get("newToday"));
        Map<String, Object> again = (Map<String, Object>) engagement.kidHome(kid).get("streak");
        assertEquals(Boolean.FALSE, again.get("newToday"));
        assertEquals(3, metricRepository.findByStudentId(kidId).orElseThrow().getActiveStreak());

        List<Map<String, Object>> badges = (List<Map<String, Object>>) engagement.kidProfile(kid).get("badges");
        assertTrue(badges.stream().anyMatch(b -> "streak_3".equals(b.get("key")) && Boolean.TRUE.equals(b.get("unlocked"))));
    }

    @Test
    void avatarsUnlockWithLevelsAndGoalsTrackTheBalance() {
        assertEquals(403, assertThrows(FamilyException.class,
                () -> engagement.setAvatar(new FamilyEngagementService.AvatarRequest("lion"), kid)).status());
        engagement.setAvatar(new FamilyEngagementService.AvatarRequest("panda"), kid);
        assertEquals("🐼", ((Map<String, Object>) engagement.kidHome(kid).get("child")).get("avatar"));

        engagement.addItem(new FamilyEngagementService.StoreItemRequest(kidId, "Bike", "🚲", 1000, false), parent);
        UUID bike = firstStoreItem();
        engagement.setGoal(new FamilyEngagementService.GoalRequest(bike), kid);
        earn(250);
        Map<String, Object> goal = (Map<String, Object>) engagement.kidHome(kid).get("goal");
        assertEquals(25, goal.get("progress"));
        assertEquals(750, goal.get("needed"));

        // Taking it out of the store clears the goal.
        engagement.archive(bike, parent);
        assertNull(engagement.kidHome(kid).get("goal"));
    }

    @Test
    void theParentSeesEachChildsLevelStreakAndWhatIsWaiting() {
        engagement.addWish(new FamilyEngagementService.WishRequest("Puppy", "🐶"), kid);
        Map<String, Object> child = familyService.children(parent).get(0);
        assertEquals(1L, child.get("wishes"));
        assertEquals(1, ((Map<String, Object>) child.get("level")).get("level"));
        Map<String, Object> profile = engagement.childProfileForParent(kidId, parent);
        assertEquals(35, ((List<?>) profile.get("calendar")).size());
        assertEquals(7, ((List<?>) profile.get("week")).size());
    }

    @Test
    void anotherFamilyCannotTouchThisStore() {
        String other = "other" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Ravi Shah", other, "correct-horse", "1111", true));
        UUID wish = (UUID) engagement.addWish(new FamilyEngagementService.WishRequest("Drone", null), kid).get("id");
        assertThrows(FamilyException.class,
                () -> engagement.price(wish, new FamilyEngagementService.PriceRequest(10, false), as(other, "PARENT")));
        assertThrows(FamilyException.class, () -> engagement.parentStore(kidId, as(other, "PARENT")));
        assertFalse(engagement.kidStore(kid).isEmpty());
    }

    @Test
    void eachPersonKeepsTheirOwnThemeOnASharedPhone() {
        assertEquals(200, profileController.setTheme(
                new com.concept.user.MobileProfileRestController.ThemeRequest("deepTeal"), kid).getStatusCode().value());
        assertEquals(400, profileController.setTheme(
                new com.concept.user.MobileProfileRestController.ThemeRequest("neonPink"), kid).getStatusCode().value());

        // Opening the child's profile on the parent's phone brings the child's colours...
        assertEquals("deepTeal", familyService.childSession(kidId, parent).get("theme"));
        // ...and handing it back brings the parent's (none saved yet).
        assertNull(familyService.parentSession(new FamilyService.PinCheck("4321"), kid).get("theme"));
    }
}
