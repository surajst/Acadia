package com.concept.devtools;

import com.concept.assignment.app.SubjectAssignmentService;
import com.concept.roster.app.PickupContactService;
import com.concept.roster.app.StudentAdminService;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.staff.app.StaffService;
import com.concept.tenant.SchoolType;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantOnboardingService;
import com.concept.tenant.TenantRepository;
import com.concept.user.UserRole;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A small preschool for end-to-end tests of the nursery features. Dev-mode
 * only. Rebuilt from scratch on every call, so a test always starts from the
 * same children with nothing recorded.
 *
 * <p>Logins (password: the demo admin password): admin@sprouts.test,
 * teacher@sprouts.test, parent@sprouts.test (Aarav's mother). Aarav's pick-up
 * list also has his grandfather, Ramesh Mehta.
 */
@RestController
public class NurseryTestHarnessController {

    static final String SUBDOMAIN = "sproutstest";
    private static final String[][] CHILDREN = {
            {"Aarav", "Mehta"}, {"Diya", "Rao"}, {"Kabir", "Nair"}, {"Meera", "Iyer"}};

    @Value("${app.dev-mode:false}")
    private boolean devMode;

    @Value("${DEMO_ADMIN_PASSWORD:}")
    private String password;

    private final TenantRepository tenants;
    private final TenantPurgeService purge;
    private final TenantOnboardingService onboarding;
    private final StaffService staff;
    private final StudentAdminService students;
    private final SubjectAssignmentService assignments;
    private final ClassSectionRepository sections;
    private final StudentRepository studentRepository;
    private final PickupContactService pickupContacts;

    public NurseryTestHarnessController(TenantRepository tenants, TenantPurgeService purge,
                                        TenantOnboardingService onboarding, StaffService staff,
                                        StudentAdminService students, SubjectAssignmentService assignments,
                                        ClassSectionRepository sections, StudentRepository studentRepository,
                                        PickupContactService pickupContacts) {
        this.tenants = tenants;
        this.purge = purge;
        this.onboarding = onboarding;
        this.staff = staff;
        this.students = students;
        this.assignments = assignments;
        this.sections = sections;
        this.studentRepository = studentRepository;
        this.pickupContacts = pickupContacts;
    }

    @PostMapping("/test/nursery")
    @Transactional
    public Map<String, Object> build() {
        if (!devMode) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Test hooks are disabled in production");
        }
        if (password == null || password.isBlank()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Set DEMO_ADMIN_PASSWORD first");
        }
        tenants.findBySubdomain(SUBDOMAIN).ifPresent(t -> purge.purge(t.getId()));

        TenantOnboardingService.NewSchool school = onboarding.createSchool("Little Sprouts Test", SUBDOMAIN,
                "admin@sprouts.test", password, "Sprouts Admin", SchoolType.PRESCHOOL);
        Tenant tenant = school.tenant;
        tenant.setOnboardingCompleted(true);
        tenants.save(tenant);
        UUID tenantId = tenant.getId();
        UUID yearId = school.academicYear.getId();
        Authentication admin = new UsernamePasswordAuthenticationToken("admin@sprouts.test", null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        UUID teacherId = staff.addStaff("Anita Kapoor", "teacher@sprouts.test", password, UserRole.TEACHER,
                tenantId, yearId, admin);

        ClassSection nursery = new ClassSection();
        nursery.setId(UUID.randomUUID());
        nursery.setTenantId(tenantId);
        nursery.setAcademicYearId(yearId);
        nursery.setGradeName("Nursery");
        nursery.setSectionName("A");
        nursery.setTeacherId(teacherId);
        sections.save(nursery);
        assignments.assignSubject(teacherId, nursery.getId(), "Play and Learning", true, tenantId);

        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < CHILDREN.length; i++) {
            students.addStudent(CHILDREN[i][0], CHILDREN[i][1], String.valueOf(i + 1), nursery.getId(), null, null,
                    i == 0 ? null : "Parent", i == 0 ? null : CHILDREN[i][1], null, tenantId, yearId, admin);
        }
        UUID aarav = studentRepository.findByClassSectionId(nursery.getId()).stream()
                .filter(s -> "Aarav".equals(s.getFirstName())).map(Student::getId).findFirst().orElseThrow();
        students.addParent("Priya", "Mehta", null, aarav, "parent@sprouts.test", password, tenantId, yearId, admin);
        pickupContacts.add(aarav, "Ramesh Mehta", "Grandfather", null, tenantId, admin);
        // Aarav's parents agreed to photos; Diya's didn't.
        studentRepository.findByIdAndTenantId(aarav, tenantId).ifPresent(s -> {
            s.setPhotoConsent(true);
            studentRepository.save(s);
        });
        out.put("aaravId", aarav);
        out.put("status", "built");
        out.put("subdomain", SUBDOMAIN);
        out.put("classId", nursery.getId());
        return out;
    }
}
