package com.concept.fees;

import com.concept.fees.data.FeeInvoice;
import com.concept.fees.data.FeeInvoiceRepository;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * The principal's dashboard offers "Fee ledger". The ledger was ADMIN-only, so
 * the click was a 403 on a page that said "Something went wrong", and its
 * "Return to dashboard" button went to "/", which rendered the login form --
 * it looked like being signed out.
 *
 * <p>The principal now reads the ledger and its two reports. Recording money,
 * raising bills and editing fee plans stay with the office, refused at the
 * endpoint as well as hidden on the page, because a hidden button is not a rule.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.dev-mode=true")
@Transactional
class PrincipalFeeLedgerTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private FeeInvoiceRepository feeInvoiceRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private ClassSectionRepository classSectionRepository;
    @Autowired private TenantRepository tenantRepository;
    @Autowired private AcademicYearRepository academicYearRepository;
    @Autowired private UserRepository userRepository;

    private UUID tenantId;
    private UUID yearId;
    private String principalEmail;
    private String adminEmail;
    private FeeInvoice invoice;

    @BeforeEach
    void setup() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        tenant.setName("Demo SSC");
        tenant.setSubdomain("ledger-" + suffix);
        tenant.setActive(true);
        tenant.setCreatedAt(Instant.now());
        tenantId = tenantRepository.saveAndFlush(tenant).getId();

        AcademicYear year = new AcademicYear();
        year.setId(UUID.randomUUID());
        year.setTenantId(tenantId);
        year.setName("2026-27");
        year.setStartDate(LocalDate.of(2026, 4, 1));
        year.setEndDate(LocalDate.of(2027, 3, 31));
        year.setCurrent(true);
        yearId = academicYearRepository.saveAndFlush(year).getId();

        ClassSection section = new ClassSection();
        section.setId(UUID.randomUUID());
        section.setTenantId(tenantId);
        section.setAcademicYearId(yearId);
        section.setGradeName("Grade 6");
        section.setSectionName("A");
        section = classSectionRepository.saveAndFlush(section);

        Student riya = new Student();
        riya.setId(UUID.randomUUID());
        riya.setTenantId(tenantId);
        riya.setAcademicYearId(yearId);
        riya.setFirstName("Riya");
        riya.setLastName("Singh");
        riya.setRollNumber("6A07");
        riya.setClassSection(section);
        riya = studentRepository.saveAndFlush(riya);

        FeeInvoice inv = new FeeInvoice();
        inv.setId(UUID.randomUUID());
        inv.setTenantId(tenantId);
        inv.setAcademicYearId(yearId);
        inv.setStudentId(riya.getId());
        inv.setInstalmentLabel("Term 1");
        inv.setDueDate(LocalDate.of(2026, 6, 1));
        inv.setTotalAmount(new BigDecimal("8000.00"));
        inv.setAmountPaid(BigDecimal.ZERO);
        inv.updateBalances();
        invoice = feeInvoiceRepository.saveAndFlush(inv);

        principalEmail = "head-" + suffix + "@example.com";
        adminEmail = "office-" + suffix + "@example.com";
        person(principalEmail, "Head Teacher", UserRole.PRINCIPAL);
        person(adminEmail, "Office Admin", UserRole.ADMIN);
    }

    private void person(String email, String name, UserRole role) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setTenantId(tenantId);
        u.setAcademicYearId(yearId);
        u.setEmail(email);
        u.setPasswordHash("irrelevant");
        u.setFullName(name);
        u.setRole(role);
        userRepository.saveAndFlush(u);
    }

    private MvcResult getAs(String email, String role, String path) throws Exception {
        return mockMvc.perform(get(path).with(user(email).roles(role))).andReturn();
    }

    @Test
    void thePrincipalCanReadTheLedger() throws Exception {
        MvcResult result = getAs(principalEmail, "PRINCIPAL", "/web/admin/fees");

        assertEquals(200, result.getResponse().getStatus());
        String html = result.getResponse().getContentAsString();
        assertTrue(html.contains("Riya"), "the ledger should list the invoice");
        assertTrue(html.contains("data-principal-ledger-note"), "the principal is told the page is read-only");
    }

    @Test
    void thePrincipalSeesNoOfficeOnlyActions() throws Exception {
        String html = getAs(principalEmail, "PRINCIPAL", "/web/admin/fees").getResponse().getContentAsString();

        assertFalse(html.contains("data-open-create-invoice"), "no Create Invoice");
        assertFalse(html.contains("data-open-custom-invoice"), "no Custom Invoice");
        assertFalse(html.contains("data-record-payment"), "no Record Payment");
        assertFalse(html.contains("data-fee-settings-link"), "no link to fee plans, which is ADMIN-only");
        // What the principal may do stays on the page.
        assertTrue(html.contains("data-cancel-invoice"), "the principal can withdraw a bill raised in error");
        assertTrue(html.contains("data-recalculate-due-dates"), "the principal can fix due dates");
    }

    @Test
    void theOfficeStillSeesEverything() throws Exception {
        String html = getAs(adminEmail, "ADMIN", "/web/admin/fees").getResponse().getContentAsString();

        assertTrue(html.contains("data-open-create-invoice"));
        assertTrue(html.contains("data-record-payment"));
        assertTrue(html.contains("data-fee-settings-link"));
        assertFalse(html.contains("data-principal-ledger-note"));
    }

    @Test
    void thePrincipalCanReadBothReports() throws Exception {
        assertEquals(200, getAs(principalEmail, "PRINCIPAL", "/web/admin/fees/defaulters").getResponse().getStatus());
        assertEquals(200, getAs(principalEmail, "PRINCIPAL", "/web/admin/fees/collections").getResponse().getStatus());
    }

    @Test
    void thePrincipalCannotRecordMoneyOrEditFeePlans() throws Exception {
        MvcResult collect = mockMvc.perform(post("/web/admin/fees/collect")
                        .with(user(principalEmail).roles("PRINCIPAL"))
                        .with(csrf())
                        .param("invoiceId", invoice.getId().toString())
                        .param("amount", "1000")
                        .param("paymentMode", "CASH"))
                .andReturn();
        assertEquals(403, collect.getResponse().getStatus(), "recording a payment stays with the office");
        assertEquals(0, feeInvoiceRepository.findByIdAndTenantId(invoice.getId(), tenantId)
                .orElseThrow().getAmountPaid().signum());

        assertEquals(403, getAs(principalEmail, "PRINCIPAL", "/web/admin/fees/settings").getResponse().getStatus());
    }

    @Test
    void aTeacherStillCannotOpenTheLedger() throws Exception {
        assertEquals(403, getAs("t@example.com", "TEACHER", "/web/admin/fees").getResponse().getStatus());
    }

    @Test
    void theSiteRootSendsASignedInUserToTheirDashboard() throws Exception {
        // "/" hands a signed-in person to /web/home, which picks their start page
        // (their own choice from My preferences, or their role's usual page).
        MvcResult principal = getAs(principalEmail, "PRINCIPAL", "/");
        assertEquals("/web/home", principal.getResponse().getRedirectedUrl(),
                "\"/\" must not render the login form for someone still signed in");
        assertEquals("/web/admin/dashboard",
                getAs(principalEmail, "PRINCIPAL", "/web/home").getResponse().getRedirectedUrl());

        assertEquals("/web/home", getAs("t@example.com", "TEACHER", "/").getResponse().getRedirectedUrl());
    }

    @Test
    void theSiteRootStillShowsTheLoginFormToVisitors() throws Exception {
        MvcResult result = mockMvc.perform(get("/")).andReturn();
        assertEquals(200, result.getResponse().getStatus());
        assertTrue(result.getResponse().getContentAsString().contains("password"));
    }
}
