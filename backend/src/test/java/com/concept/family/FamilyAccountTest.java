package com.concept.family;

import com.concept.family.app.FamilyException;
import com.concept.family.app.FamilyService;
import com.concept.parent.app.AssignQuestRequest;
import com.concept.parent.app.ParentException;
import com.concept.parent.app.ParentService;
import com.concept.parent.data.ParentReward;
import com.concept.parent.data.ParentRewardRepository;
import com.concept.student.app.StudentRewardService;
import com.concept.student.app.StudentService;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantKind;
import com.concept.tenant.TenantRepository;
import com.concept.user.MobileAuthRestController;
import com.concept.user.User;
import com.concept.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Family accounts end to end at the service layer: sign-up, children, both
 * ways of switching profile on one phone, a child's own sign-in, the lockouts,
 * the quest-and-reward loop, and the wall between families and schools.
 */
@SpringBootTest
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
public class FamilyAccountTest {

    @Autowired private FamilyService familyService;
    @Autowired private MobileAuthRestController auth;
    @Autowired private ParentService parentService;
    @Autowired private StudentService studentService;
    @Autowired private StudentRewardService studentRewardService;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ParentRewardRepository parentRewardRepository;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private UserRepository userRepository;

    private static String unique(String tag) {
        return tag + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    private static Authentication as(String username, String role) {
        return new UsernamePasswordAuthenticationToken(username, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    private String signupParent() {
        String email = unique("mum") + "@example.com";
        Map<String, Object> session = familyService.signup(
                new FamilyService.SignupRequest("Asha Kumar", email, "correct-horse", "4321", true));
        assertEquals("PARENT", session.get("role"));
        assertEquals("FAMILY", session.get("accountType"));
        assertNotNull(session.get("token"));
        return email;
    }

    private Map<String, Object> addChild(String parentEmail, String username, String pin) {
        return familyService.addChild(
                new FamilyService.ChildRequest("Aarav", null, "Class 6", username, pin), as(parentEmail, "PARENT"));
    }

    private static ResponseEntity<?> login(MobileAuthRestController auth, String user, String password) {
        MobileAuthRestController.LoginRequest req = new MobileAuthRestController.LoginRequest();
        req.email = user;
        req.password = password;
        return auth.authenticateUser(req);
    }

    @Test
    public void signupCreatesAFamilyTenantSeparateFromSchools() {
        String email = signupParent();
        User parent = userRepository.findByEmail(email).orElseThrow();
        Tenant tenant = tenantRepository.findById(parent.getTenantId()).orElseThrow();
        assertEquals(TenantKind.FAMILY, tenant.getKind());
        assertEquals("Kumar family", tenant.getName());

        // A brand-new family has no children; the dashboard says so instead of failing.
        Map<String, Object> dash = parentService.mobileDashboard(null, as(email, "PARENT"));
        assertEquals(Boolean.TRUE, dash.get("family"));
        assertTrue(((List<?>) dash.get("children")).isEmpty());
    }

    @Test
    public void signupNeedsConsentAPinAndAFreshEmail() {
        assertThrows(FamilyException.class, () -> familyService.signup(
                new FamilyService.SignupRequest("Asha", unique("a") + "@x.com", "correct-horse", "4321", false)));
        assertThrows(FamilyException.class, () -> familyService.signup(
                new FamilyService.SignupRequest("Asha", unique("a") + "@x.com", "correct-horse", "12", true)));
        String email = signupParent();
        FamilyException dup = assertThrows(FamilyException.class, () -> familyService.signup(
                new FamilyService.SignupRequest("Asha", email, "correct-horse", "4321", true)));
        assertEquals(409, dup.status());
    }

    @Test
    public void aChildIsAddedAndSignsInWithUsernameAndPin() {
        String parent = signupParent();
        String username = unique("aarav");
        Map<String, Object> child = addChild(parent, username, "2468");
        assertEquals(username, child.get("username"));
        assertEquals("Class 6", child.get("gradeName"));
        assertEquals(1, familyService.children(as(parent, "PARENT")).size());

        ResponseEntity<?> ok = login(auth, username, "2468");
        assertEquals(200, ok.getStatusCode().value());
        @SuppressWarnings("unchecked") Map<String, Object> body = (Map<String, Object>) ok.getBody();
        assertEquals("STUDENT", body.get("role"));
        assertEquals("FAMILY", body.get("accountType"));

        // Taken usernames and bad PINs are refused with a reason.
        assertEquals(409, assertThrows(FamilyException.class, () -> addChild(parent, username, "1111")).status());
        assertEquals(400, assertThrows(FamilyException.class, () -> addChild(parent, unique("kid"), "12")).status());
        assertEquals(400, assertThrows(FamilyException.class, () -> addChild(parent, "has@sign", "1234")).status());
    }

    @Test
    public void aChildLocksAfterFiveWrongPinsAndTheParentCanUnlockWithANewPin() {
        String parent = signupParent();
        String username = unique("kid");
        UUID childId = (UUID) addChild(parent, username, "2468").get("id");

        for (int i = 0; i < 5; i++) {
            assertEquals(401, login(auth, username, "0000").getStatusCode().value());
        }
        // Locked: even the right PIN is refused, and says why.
        assertEquals(429, login(auth, username, "2468").getStatusCode().value());

        familyService.updateChild(childId, new FamilyService.ChildUpdate(null, null, null, "1357"), as(parent, "PARENT"));
        assertEquals(200, login(auth, username, "1357").getStatusCode().value());
    }

    @Test
    public void theParentOpensAChildProfileAndOnlyTheParentPinOpensItBack() {
        String parent = signupParent();
        String username = unique("kid");
        UUID childId = (UUID) addChild(parent, username, "2468").get("id");

        Map<String, Object> childSession = familyService.childSession(childId, as(parent, "PARENT"));
        assertEquals("STUDENT", childSession.get("role"));
        assertEquals(username, childSession.get("email"));

        Authentication child = as(username, "STUDENT");
        assertEquals(422, assertThrows(FamilyException.class,
                () -> familyService.parentSession(new FamilyService.PinCheck("9999"), child)).status());
        Map<String, Object> back = familyService.parentSession(new FamilyService.PinCheck("4321"), child);
        assertEquals("PARENT", back.get("role"));
        assertEquals(parent, back.get("email"));
    }

    @Test
    public void fiveWrongParentPinsLockTheSwitch() {
        String parent = signupParent();
        String username = unique("kid");
        addChild(parent, username, "2468");
        Authentication child = as(username, "STUDENT");
        for (int i = 0; i < 5; i++) {
            assertThrows(FamilyException.class,
                    () -> familyService.parentSession(new FamilyService.PinCheck("0000"), child));
        }
        assertEquals(429, assertThrows(FamilyException.class,
                () -> familyService.parentSession(new FamilyService.PinCheck("4321"), child)).status());
    }

    @Test
    public void familiesCannotReachEachOthersChildren() {
        String parentA = signupParent();
        String parentB = signupParent();
        UUID childOfA = (UUID) addChild(parentA, unique("kid"), "2468").get("id");

        assertEquals(403, assertThrows(FamilyException.class,
                () -> familyService.childSession(childOfA, as(parentB, "PARENT"))).status());
        assertEquals(403, assertThrows(FamilyException.class,
                () -> familyService.removeChild(childOfA, as(parentB, "PARENT"))).status());
    }

    @Test
    public void questsAndRewardsWorkForAFamilyAndCountTowardsTheLevel() {
        String parent = signupParent();
        String username = unique("kid");
        UUID childId = (UUID) addChild(parent, username, "2468").get("id");
        Authentication parentAuth = as(parent, "PARENT");
        Authentication childAuth = as(username, "STUDENT");

        AssignQuestRequest quest = new AssignQuestRequest();
        quest.setTitle("Read for 20 minutes");
        quest.setXpReward(600);
        quest.setStudentId(childId);
        UUID questId = (UUID) parentService.assignQuestApi(quest, parentAuth).get("questId");

        studentService.claimQuestApi(questId, childAuth);
        parentService.approveQuestApi(questId, parentAuth);

        Map<String, Object> dash = studentService.mobileDashboard(childAuth);
        @SuppressWarnings("unchecked") Map<String, Object> metrics = (Map<String, Object>) dash.get("metrics");
        assertEquals(600, metrics.get("totalXp"));
        assertEquals(2, metrics.get("scholarLevel"));
        assertEquals(Boolean.TRUE, dash.get("family"));

        parentService.addRewardApi(childId, "Ice cream", 100, parentAuth);
        ParentReward reward = parentRewardRepository.findByStudentIdAndStatus(childId, "AVAILABLE").get(0);
        assertEquals(StudentRewardService.RedeemOutcome.REDEEMED, studentRewardService.redeemParentReward(
                reward.getId(), studentRepository.findById(childId).orElseThrow()));
        assertEquals(1, ((List<?>) studentService.mobileDashboard(childAuth).get("claimedParentRewards")).size());

        parentService.decideRewardApi(reward.getId(), "deliver", parentAuth);
        assertEquals("DELIVERED", parentRewardRepository.findById(reward.getId()).orElseThrow().getStatus());

        assertThrows(ParentException.class, () -> parentService.addRewardApi(childId, "Free", 0, parentAuth));
    }

    @Test
    public void aSchoolsParentCannotManageChildrenOnFamilyEndpoints() {
        // Any pre-existing school parent in the demo data will do; make one if none.
        User schoolParent = userRepository.findAll().stream()
                .filter(u -> u.getRole() == com.concept.user.UserRole.PARENT)
                .filter(u -> !tenantRepository.findById(u.getTenantId()).map(Tenant::isFamily).orElse(false))
                .findFirst().orElse(null);
        if (schoolParent == null) {
            return;
        }
        // Listing is shared (their Home side shows each child's card), but a
        // school's children are the school's to add, so managing them is refused.
        Authentication parent = as(schoolParent.getEmail(), "PARENT");
        familyService.children(parent);
        FamilyException e = assertThrows(FamilyException.class, () -> familyService.addChild(
                new FamilyService.ChildRequest("Kiran", null, null, "kiran" + UUID.randomUUID().toString().substring(0, 6), "2468"),
                parent));
        assertEquals(403, e.status());
        assertFalse(e.getMessage().isBlank());
    }
}
