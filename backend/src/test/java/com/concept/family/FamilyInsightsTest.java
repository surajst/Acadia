package com.concept.family;

import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyInsightsService;
import com.concept.family.app.FamilyService;
import com.concept.family.app.FamilyVolunteerService;
import com.concept.family.app.InterestClassifier;
import com.concept.parent.app.AssignQuestRequest;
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

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The parent's "Needs you" inbox, each child's week, and their areas of interest. */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
@SuppressWarnings("unchecked")
public class FamilyInsightsTest {

    @Autowired private FamilyService familyService;
    @Autowired private FamilyInsightsService insights;
    @Autowired private FamilyEngagementService engagement;
    @Autowired private FamilyVolunteerService volunteer;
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
        String email = "ins" + tag + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Asha Kumar", email, "correct-horse", "4321", true));
        parent = as(email, "PARENT");
        String username = "kid" + tag;
        kidId = (UUID) familyService.addChild(
                new FamilyService.ChildRequest("Aarav", null, "Class 6", username, "2468"), parent).get("id");
        kid = as(username, "STUDENT");
    }

    private UUID quest(String title, int xp) {
        AssignQuestRequest q = new AssignQuestRequest();
        q.setTitle(title);
        q.setXpReward(xp);
        q.setStudentId(kidId);
        return (UUID) parentService.assignQuestApi(q, parent).get("questId");
    }

    private void done(String title, int xp) {
        UUID id = quest(title, xp);
        studentService.claimQuestApi(id, kid);
        parentService.approveQuestApi(id, parent);
    }

    @Test
    void theClassifierSortsEverydayTitles() {
        assertEquals("sports", InterestClassifier.classify("Football practice").get(0).key());
        assertEquals("reading", InterestClassifier.classify("Read for 20 minutes").get(0).key());
        assertEquals("academics", InterestClassifier.classify("Finish maths homework").get(0).key());
        assertEquals("chores", InterestClassifier.classify("Make your bed").get(0).key());
        assertEquals("nature", InterestClassifier.classify("Water the plants").get(0).key());
        assertEquals("games", InterestClassifier.classify("30 min game time").get(0).key());
        // Times tables are studies, not laying the table.
        assertEquals(List.of("academics"), InterestClassifier.classify("Practise times tables").stream().map(InterestClassifier.Area::key).toList());
        // One title can be two things; a title that is nothing is not guessed.
        assertEquals(2, InterestClassifier.classify("Bake a cake with Dadi").size());
        assertTrue(InterestClassifier.classify("Ice cream trip").isEmpty());
        // A card for a teacher is art, not teaching; cutting vegetables for dinner is cooking, not a habit.
        assertEquals(List.of("arts"), InterestClassifier.classify("Made a card for my teacher").stream().map(InterestClassifier.Area::key).toList());
        assertTrue(InterestClassifier.classify("Cut the vegetables for dinner").stream().noneMatch(a -> a.key().equals("habits")));
    }

    @Test
    void theInboxListsEverythingWaitingWithTheChild() {
        UUID q = quest("Read for 20 minutes", 30);
        studentService.claimQuestApi(q, kid);
        volunteer.submit("Helped grandma with groceries", "All the bags", "🛒", null, kid);
        engagement.addWish(new FamilyEngagementService.WishRequest("Football", "⚽"), kid);

        Map<String, Object> inbox = insights.inbox(parent);
        List<Map<String, Object>> items = (List<Map<String, Object>>) inbox.get("items");
        assertEquals(3, inbox.get("total"));
        assertEquals(List.of("QUEST", "HELPED", "WISH"), items.stream().map(i -> i.get("kind")).toList());
        assertEquals("Aarav", items.get(0).get("childName"));
        assertEquals(30, items.get(0).get("xp"));
        assertEquals(q, items.get(0).get("id"));

        // Approving the quest takes it out of the inbox.
        parentService.approveQuestApi(q, parent);
        assertEquals(2, insights.inbox(parent).get("total"));
    }

    @Test
    void interestsFavourWhatTheChildChoseAndOfferIdeas() {
        done("Make your bed", 20);
        done("Make your bed again", 20);
        volunteer.submit("Football with the neighbours", null, "⚽", null, kid);
        engagement.addWish(new FamilyEngagementService.WishRequest("New cricket bat", "🏏"), kid);

        Map<String, Object> page = insights.interests(kidId, parent);
        List<Map<String, Object>> areas = (List<Map<String, Object>>) page.get("areas");
        // Two things the child chose (2 points each) outweigh two chores set by the parent (1 each).
        assertEquals("sports", areas.get(0).get("key"));
        assertEquals(4, areas.get(0).get("points"));
        assertEquals(2, areas.get(0).get("chose"));
        assertEquals("chores", areas.get(1).get("key"));
        assertEquals(2, areas.get(1).get("done"));
        assertEquals(4, page.get("signals"));
        assertTrue(((List<Map<String, Object>>) page.get("ideas")).stream().anyMatch(i -> "Sports & fitness".equals(i.get("area"))));
        assertTrue(((List<Map<String, Object>>) page.get("untried")).stream().anyMatch(a -> "arts".equals(a.get("key"))));
    }

    @Test
    void aRewardedVolunteerTaskIsCountedOnce() {
        Map<String, Object> t = volunteer.submit("Helped clean the park", null, "🧹", null, kid);
        volunteer.review((UUID) t.get("id"), new FamilyVolunteerService.Review(true, 25, null), parent);
        List<Map<String, Object>> areas = (List<Map<String, Object>>) insights.interests(kidId, parent).get("areas");
        Map<String, Object> helping = areas.stream().filter(a -> "helping".equals(a.get("key"))).findFirst().orElseThrow();
        assertEquals(2, helping.get("points"));
    }

    @Test
    void theChildCardCarriesTheWeekAndTopInterests() {
        done("Read for 20 minutes", 30);
        Map<String, Object> child = ((List<Map<String, Object>>) familyService.children(parent)).get(0);
        List<Map<String, Object>> week = (List<Map<String, Object>>) child.get("week");
        assertEquals(7, week.size());
        assertEquals(30, week.get(6).get("xp"));
        assertEquals(30, child.get("weekXp"));
        assertEquals("reading", ((List<Map<String, Object>>) child.get("interests")).get(0).get("key"));
    }

    @Test
    void anotherFamilysChildIsOffLimits() {
        String email = "other" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Ravi Rao", email, "correct-horse", "1111", true));
        assertThrows(FamilyException.class, () -> insights.interests(kidId, as(email, "PARENT")));
        assertEquals(0, insights.inbox(as(email, "PARENT")).get("total"));
    }
}
