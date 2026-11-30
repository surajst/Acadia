package com.concept.family;

import com.concept.family.app.FamilyEngagementService;
import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyService;
import com.concept.family.app.FamilyVolunteerService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Volunteer tasks: a child sends what they did; a parent rewards it, or not. */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
@SuppressWarnings("unchecked")
public class FamilyVolunteerTest {

    @Autowired private FamilyService familyService;
    @Autowired private FamilyVolunteerService volunteer;
    @Autowired private FamilyEngagementService engagement;

    private Authentication parent;
    private Authentication kid;
    private UUID kidId;

    private static Authentication as(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    @BeforeEach
    void family() {
        String tag = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String email = "vol" + tag + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Asha Kumar", email, "correct-horse", "4321", true));
        parent = as(email, "PARENT");
        String username = "kid" + tag;
        kidId = (UUID) familyService.addChild(
                new FamilyService.ChildRequest("Aarav", null, null, username, "2468"), parent).get("id");
        kid = as(username, "STUDENT");
    }

    private static byte[] png() throws Exception {
        BufferedImage img = new BufferedImage(64, 48, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    @Test
    void aRewardedTaskPaysXpAndCountsTowardsLevelAndBadges() {
        Map<String, Object> sent = volunteer.submit("Washed the car", "With dad's help", "🚗", null, kid);
        assertEquals("SUBMITTED", sent.get("status"));
        assertEquals(1L, familyService.children(parent).get(0).get("volunteerToReview"));

        Map<String, Object> reviewed = volunteer.review((UUID) sent.get("id"),
                new FamilyVolunteerService.Review(true, 75, "Great job!"), parent);
        assertEquals("REWARDED", reviewed.get("status"));
        assertEquals(75, reviewed.get("xp"));

        Map<String, Object> home = engagement.kidHome(kid);
        assertEquals(75, home.get("balance"));
        assertEquals(75, ((Map<String, Object>) home.get("level")).get("lifetimeXp"));
        List<Map<String, Object>> answered = (List<Map<String, Object>>) ((Map<String, Object>) home.get("volunteer")).get("answered");
        assertEquals("Great job!", answered.get(0).get("comment"));

        List<Map<String, Object>> badges = (List<Map<String, Object>>) engagement.kidProfile(kid).get("badges");
        assertTrue(badges.stream().anyMatch(b -> "helping_hand".equals(b.get("key")) && Boolean.TRUE.equals(b.get("unlocked"))));

        // Answered once only.
        assertEquals(409, assertThrows(FamilyException.class, () -> volunteer.review((UUID) sent.get("id"),
                new FamilyVolunteerService.Review(true, 10, null), parent)).status());
    }

    @Test
    void notRewardedPaysNothingButKeepsTheComment() {
        UUID id = (UUID) volunteer.submit("Made my bed", null, null, null, kid).get("id");
        Map<String, Object> r = volunteer.review(id, new FamilyVolunteerService.Review(false, null, "That one is every day!"), parent);
        assertEquals("NOT_REWARDED", r.get("status"));
        assertEquals(0, engagement.kidHome(kid).get("balance"));
        assertEquals("That one is every day!", volunteer.mine(kid).get(0).get("comment"));
    }

    @Test
    void aPhotoIsStoredPrivatelyAndLinked() throws Exception {
        Map<String, Object> sent = volunteer.submit("Planted a tree", null, "🌳", png(), kid);
        assertNotNull(sent.get("photoThumb"));
        assertNotNull(volunteer.forChild(kidId, parent).get(0).get("photo"));
        assertEquals(400, assertThrows(FamilyException.class,
                () -> volunteer.submit("Not a photo", null, null, "hello".getBytes(), kid)).status());
    }

    @Test
    void theParentChoosesAReasonableAmountAndOnlyForTheirOwnChild() {
        UUID id = (UUID) volunteer.submit("Helped grandma", null, null, null, kid).get("id");
        assertThrows(FamilyException.class, () -> volunteer.review(id, new FamilyVolunteerService.Review(true, 0, null), parent));
        assertThrows(FamilyException.class, () -> volunteer.review(id, new FamilyVolunteerService.Review(true, 9999, null), parent));

        String other = "other" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        familyService.signup(new FamilyService.SignupRequest("Ravi Shah", other, "correct-horse", "1111", true));
        assertThrows(FamilyException.class, () -> volunteer.review(id, new FamilyVolunteerService.Review(true, 10, null), as(other, "PARENT")));
        assertThrows(FamilyException.class, () -> volunteer.forChild(kidId, as(other, "PARENT")));
        assertNull(volunteer.mine(kid).get(0).get("xp"));
        assertThrows(FamilyException.class, () -> volunteer.submit("  ", null, null, null, kid));
    }
}
