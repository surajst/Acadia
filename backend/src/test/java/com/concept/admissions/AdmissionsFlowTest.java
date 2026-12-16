package com.concept.admissions;

import com.concept.admissions.app.AdmissionCaptureService;
import com.concept.admissions.app.AdmissionSettingsService;
import com.concept.admissions.app.AdmissionViews.CaptureOutcome;
import com.concept.admissions.app.AdmissionViews.CaptureResult;
import com.concept.admissions.app.AdmissionViews.ConvertResult;
import com.concept.admissions.app.AdmissionViews.EnquiryDetailView;
import com.concept.admissions.app.AdmissionViews.EnquiryView;
import com.concept.admissions.app.AdmissionViews.NewEnquiry;
import com.concept.admissions.app.AdmissionViews.SettingsCommand;
import com.concept.admissions.app.AdmissionViews.SettingsView;
import com.concept.admissions.app.AdmissionsException;
import com.concept.admissions.app.AdmissionsService;
import com.concept.admissions.app.CallReport;
import com.concept.admissions.app.CallVerifier;
import com.concept.fees.data.FeePlan;
import com.concept.fees.data.FeePlanRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.AcademicYear;
import com.concept.tenant.AcademicYearRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * An admissions enquiry from end to end, through the database: a call reported
 * by the agent, checked with the calling service and filed once; the office
 * adding and working one; admitting the child onto the roster; and the page the
 * agent answers from. Nutaan itself is stood in for.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class AdmissionsFlowTest {

    @Autowired private TenantRepository tenantRepository;
    @Autowired private AcademicYearRepository academicYearRepository;
    @Autowired private ClassSectionRepository classSectionRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private FeePlanRepository feePlanRepository;
    @Autowired private AdmissionsService admissions;
    @Autowired private AdmissionSettingsService settings;
    @Autowired private AdmissionCaptureService capture;
    @Autowired private MockMvc mvc;
    @MockBean private CallVerifier verifier;

    private final ObjectMapper json = new ObjectMapper();
    private String suffix;
    private UUID tenantId;
    private UUID yearId;
    private Authentication admin;
    private ClassSection grade3;
    private SettingsView line;

    @BeforeEach
    void setup() {
        suffix = UUID.randomUUID().toString().substring(0, 8);
        tenantId = school("Sunrise Public School");
        yearId = currentYear(tenantId);
        admin = auth(person(tenantId, yearId, "anil", UserRole.ADMIN));
        grade3 = section("Grade 3", "A");
        section("LKG", "A");
        FeePlan plan = new FeePlan();
        plan.setId(UUID.randomUUID());
        plan.setTenantId(tenantId);
        plan.setAcademicYearId(yearId);
        plan.setGradeLevel("Grade 3");
        plan.setAnnualAmount(new BigDecimal("72000"));
        feePlanRepository.saveAndFlush(plan);
        line = settings.settings(tenantId, yearId);
        when(verifier.isConfigured()).thenReturn(true);
    }

    @Test
    void aCheckedCallIsFiledOnceFromTheServicesOwnRecord() throws Exception {
        when(verifier.lookUp("call-1")).thenReturn(Optional.of(new CallReport("call-1", null, "+919876543210",
                "Wants Grade 3 for next June", "https://rec/1.wav", "completed",
                Map.of("parent_name", "Ramesh Sharma", "child_name", "Arjun", "class_wanted", "Grade 3"))));
        JsonNode posted = json.readTree("{\"callId\":\"call-1\",\"fromNumber\":\"+910000000000\"}");

        CaptureResult first = capture.captureCall(token(), posted);
        assertEquals(CaptureOutcome.CREATED, first.outcome());
        EnquiryView e = admissions.detail(tenantId, first.enquiryId()).enquiry();
        assertEquals("Ramesh Sharma", e.parentName());
        assertEquals("+919876543210", e.phone(), "Nutaan's record, not the posted body");
        assertEquals("Grade 3", e.classWanted());
        assertEquals("NEW", e.status());
        assertEquals("PHONE_AGENT", e.source());
        assertTrue(e.verified());

        CaptureResult again = capture.captureCall(token(), posted);
        assertEquals(CaptureOutcome.ALREADY_FILED, again.outcome(), "a retried webhook files nothing new");
        assertEquals(first.enquiryId(), again.enquiryId());
        assertEquals(1, admissions.list(tenantId).size());
    }

    @Test
    void forgedLostAndForeignCallsAreRefused() throws Exception {
        when(verifier.lookUp(anyString())).thenReturn(Optional.empty());
        assertKind(AdmissionsException.Kind.REJECTED, () -> capture.captureCall(token(), body("made-up")));
        assertKind(AdmissionsException.Kind.NOT_FOUND, () -> capture.captureCall("not-a-token", body("made-up")));
        assertKind(AdmissionsException.Kind.INVALID, () -> capture.captureCall(token(), json.readTree("{}")));

        settings.update(tenantId, yearId, new SettingsCommand(true, null, null, null, null, null, "our-agent"), admin);
        when(verifier.lookUp("theirs")).thenReturn(Optional.of(new CallReport("theirs", "other-agent", "+91", null, null, null, Map.of())));
        assertKind(AdmissionsException.Kind.REJECTED, () -> capture.captureCall(token(), body("theirs")));

        when(verifier.lookUp("down")).thenThrow(new CallVerifier.CallVerifierUnavailable("down", null));
        assertKind(AdmissionsException.Kind.UNAVAILABLE, () -> capture.captureCall(token(), body("down")));
        assertTrue(admissions.list(tenantId).isEmpty());
    }

    @Test
    void withoutAnApiKeyTheCallIsTakenAsSentAndMarkedUnchecked() throws Exception {
        when(verifier.isConfigured()).thenReturn(false);
        CaptureResult r = capture.captureCall(token(), json.readTree(
                "{\"call_id\":\"c-9\",\"from_number\":\"+919811111111\",\"outcome\":\"no_response\"}"));
        EnquiryView e = admissions.detail(tenantId, r.enquiryId()).enquiry();
        assertFalse(e.verified());
        assertEquals("+919811111111", e.phone(), "a hang-up still files a number to ring back");
        assertEquals(CaptureOutcome.IGNORED,
                capture.captureCall(token(), json.readTree("{\"type\":\"sms.received\",\"from\":\"+91\"}")).outcome());
    }

    @Test
    void theOfficeAddsAndWorksAnEnquiry() {
        assertKind(AdmissionsException.Kind.INVALID, () -> admissions.create(tenantId, yearId,
                new NewEnquiry("WALK_IN", "Lata", "abc", null, null, null, null), admin));
        EnquiryView e = admissions.create(tenantId, yearId,
                new NewEnquiry("WALK_IN", "Lata Iyer", "98450 12345", "Diya", "LKG", null, "Asked about the bus"), admin);
        assertEquals("Walk-in", e.sourceLabel());

        EnquiryDetailView d = admissions.changeStatus(tenantId, e.id(), "VISIT_BOOKED", admin);
        d = admissions.setFollowUp(tenantId, e.id(), LocalDate.now().plusDays(2), admin);
        d = admissions.addNote(tenantId, e.id(), "Visiting Saturday 10am", admin);
        assertEquals("VISIT_BOOKED", d.enquiry().status());
        assertNotNull(d.enquiry().nextFollowUp());
        assertEquals(List.of("Asked about the bus", "Status: New → Visit booked", "Visiting Saturday 10am"),
                d.notes().stream().map(n -> n.body()).toList());

        d = admissions.changeStatus(tenantId, e.id(), "NOT_JOINING", admin);
        assertEquals(null, d.enquiry().nextFollowUp(), "nothing to call back about");
        assertFalse(d.enquiry().open());
    }

    @Test
    void anotherSchoolCannotSeeOrTouchTheEnquiry() {
        EnquiryView e = admissions.create(tenantId, yearId,
                new NewEnquiry("WALK_IN", "Lata Iyer", "9845012345", null, null, null, null), admin);
        UUID other = school("Other School");
        assertTrue(admissions.list(other).isEmpty());
        assertKind(AdmissionsException.Kind.NOT_FOUND, () -> admissions.detail(other, e.id()));
        assertKind(AdmissionsException.Kind.NOT_FOUND, () -> admissions.changeStatus(other, e.id(), "CONTACTED", admin));
    }

    @Test
    void admittingPutsTheChildOnTheRosterWithTheParentAsGuardian() {
        EnquiryView e = admissions.create(tenantId, yearId,
                new NewEnquiry("PHONE_OFFICE", "Ramesh Kumar Sharma", "9876543210", "Arjun Sharma", "Grade 3", null, null), admin);
        ConvertResult r = admissions.admit(tenantId, yearId, e.id(), grade3.getId(), "3A-41", "Arjun", "Sharma", admin);
        assertNotNull(r.studentId());
        Student s = studentRepository.findById(r.studentId()).orElseThrow();
        assertEquals("Arjun", s.getFirstName());
        assertEquals(grade3.getId(), s.getClassSection().getId());
        assertEquals(1, s.getParents().size());
        assertEquals("ADMITTED", admissions.detail(tenantId, e.id()).enquiry().status());

        assertKind(AdmissionsException.Kind.INVALID, () ->
                admissions.admit(tenantId, yearId, e.id(), grade3.getId(), "3A-42", "Arjun", "Sharma", admin));
        EnquiryView sibling = admissions.create(tenantId, yearId,
                new NewEnquiry("WALK_IN", "Ramesh", "9876543210", "Asha", "Grade 3", null, null), admin);
        assertKind(AdmissionsException.Kind.INVALID, () ->
                admissions.admit(tenantId, yearId, sibling.id(), grade3.getId(), "3A-41", "Asha", null, admin));
    }

    @Test
    void theAgentsPageAndTheWebhookAreOpenButTheDeskIsNot() throws Exception {
        settings.update(tenantId, yearId, new SettingsCommand(true, "Grade 1: six years by 1 June", null, null,
                "Office 9-1, Mon-Sat", null, null), admin);
        String page = mvc.perform(get(line.infoPath()))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_PLAIN))
                .andReturn().getResponse().getContentAsString();
        assertTrue(page.contains("Sunrise Public School"));
        assertTrue(page.contains("Classes at this school: LKG, Grade 3."), page);
        assertTrue(page.contains("Grade 3: Rs 72,000 per year"), page);
        assertTrue(page.contains("Office 9-1, Mon-Sat"));

        mvc.perform(get("/api/public/admissions/nope/info")).andExpect(status().isNotFound());
        mvc.perform(post("/api/public/admissions/calls/nope").contentType(MediaType.APPLICATION_JSON).content("{\"callId\":\"x\"}"))
                .andExpect(status().isNotFound());
        when(verifier.lookUp("down")).thenThrow(new CallVerifier.CallVerifierUnavailable("down", null));
        mvc.perform(post(line.webhookPath()).contentType(MediaType.APPLICATION_JSON).content("{\"callId\":\"down\"}"))
                .andExpect(status().isServiceUnavailable());
        mvc.perform(get("/api/admin/admissions/enquiries")).andExpect(status().isUnauthorized());
    }

    @Test
    void aNewWebhookAddressRetiresTheOldOne() throws Exception {
        String old = token();
        SettingsView fresh = settings.newWebhookAddress(tenantId, yearId, admin);
        assertFalse(fresh.webhookPath().endsWith(old));
        assertEquals(line.infoPath(), fresh.infoPath(), "the agent's answers page is unchanged");
        assertKind(AdmissionsException.Kind.NOT_FOUND, () -> capture.captureCall(old, body("x")));
    }

    // ── helpers ──────────────────────────────────────────────────────────

    private String token() {
        String path = settings.settings(tenantId, yearId).webhookPath();
        return path.substring(path.lastIndexOf('/') + 1);
    }

    private JsonNode body(String callId) throws Exception {
        return json.readTree("{\"callId\":\"" + callId + "\"}");
    }

    private interface Action { void run() throws Exception; }

    private static void assertKind(AdmissionsException.Kind kind, Action action) {
        AdmissionsException e = assertThrows(AdmissionsException.class, action::run);
        assertEquals(kind, e.kind(), e.getMessage());
    }

    private UUID school(String name) {
        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        tenant.setName(name);
        tenant.setSubdomain("adm-" + UUID.randomUUID().toString().substring(0, 8));
        tenant.setActive(true);
        tenant.setCreatedAt(Instant.now());
        return tenantRepository.saveAndFlush(tenant).getId();
    }

    private UUID currentYear(UUID tenant) {
        AcademicYear year = new AcademicYear();
        year.setId(UUID.randomUUID());
        year.setTenantId(tenant);
        year.setName("2026-27");
        year.setStartDate(LocalDate.now().minusMonths(3));
        year.setEndDate(LocalDate.now().plusMonths(9));
        year.setCurrent(true);
        return academicYearRepository.saveAndFlush(year).getId();
    }

    private ClassSection section(String grade, String name) {
        ClassSection cs = new ClassSection();
        cs.setId(UUID.randomUUID());
        cs.setTenantId(tenantId);
        cs.setAcademicYearId(yearId);
        cs.setGradeName(grade);
        cs.setSectionName(name);
        return classSectionRepository.saveAndFlush(cs);
    }

    private User person(UUID tenant, UUID year, String name, UserRole role) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenant);
        u.setAcademicYearId(year);
        u.setEmail(name + "-" + suffix + "@example.com");
        u.setPasswordHash("irrelevant");
        u.setFullName(name);
        u.setRole(role);
        return userRepository.saveAndFlush(u);
    }

    private static Authentication auth(User u) {
        return new UsernamePasswordAuthenticationToken(u.getEmail(), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + u.getRole().name())));
    }
}
