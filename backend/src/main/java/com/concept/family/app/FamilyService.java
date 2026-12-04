package com.concept.family.app;

import com.concept.academics.data.StudentMetric;
import com.concept.academics.data.StudentMetricRepository;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Parent;
import com.concept.shared.data.ParentRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.AcademicYear;
import com.concept.tenant.AcademicYearRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantKind;
import com.concept.tenant.TenantRepository;
import com.concept.tenant.TenantTier;
import com.concept.tenant.SchoolType;
import com.concept.user.CurrentUserService;
import com.concept.user.FamilySignInGuard;
import com.concept.user.SessionPayloads;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Family accounts: a parent with no school signs up, adds their children, and
 * the children use ACADIA on the parent's phone or their own.
 *
 * <h2>A family is a tenant</h2>
 * Each family gets its own tenant (kind FAMILY), academic year and one class
 * section per class its children are in. That is what lets quests, rewards, XP
 * and every tenant and ownership check already written for schools work for a
 * family without a second copy: a parent's quest for their child is the same
 * ParentQuest row a school parent creates. Schools are untouched -- nothing here
 * runs for a SCHOOL tenant, and the two kinds never share a tenant.
 *
 * <h2>Children's accounts</h2>
 * A child signs in with a username and a 4-6 digit PIN (stored as the account's
 * password, so the ordinary sign-in works on their own device). Usernames share
 * the column with email addresses and so are unique across ACADIA; they cannot
 * contain "@", so a username can never be mistaken for, or squat, an address.
 *
 * <h2>One phone, several people</h2>
 * The parent can open any of their children's profiles on their phone without a
 * PIN; getting back to the parent's profile takes the parent's PIN. Both are a
 * fresh session for the other account, minted only after the relationship is
 * checked, so a child's token can never act as the parent.
 */
@Service
public class FamilyService {

    static final int MAX_CHILDREN = 8;
    static final int MAX_PIN_FAILURES = 5;
    static final Duration PIN_LOCK = Duration.ofMinutes(15);

    private static final Pattern PARENT_PIN = Pattern.compile("^\\d{4}$");
    private static final Pattern CHILD_PIN = Pattern.compile("^\\d{4,6}$");
    private static final Pattern USERNAME = Pattern.compile("^[a-z0-9][a-z0-9._]{2,29}$");
    /** For a family's own class sections, which have no real sections. */
    private static final String HOME_SECTION = "Home";

    private final TenantRepository tenantRepository;
    private final AcademicYearRepository academicYearRepository;
    private final UserRepository userRepository;
    private final ParentRepository parentRepository;
    private final StudentRepository studentRepository;
    private final ClassSectionRepository classSectionRepository;
    private final StudentMetricRepository studentMetricRepository;
    private final CurrentUserService currentUserService;
    private final PasswordEncoder passwordEncoder;
    private final SessionPayloads sessionPayloads;
    private final FamilyEngagementService engagement;
    private final FamilyInsightsService insights;

    public FamilyService(TenantRepository tenantRepository,
                         AcademicYearRepository academicYearRepository,
                         UserRepository userRepository,
                         ParentRepository parentRepository,
                         StudentRepository studentRepository,
                         ClassSectionRepository classSectionRepository,
                         StudentMetricRepository studentMetricRepository,
                         CurrentUserService currentUserService,
                         PasswordEncoder passwordEncoder,
                         SessionPayloads sessionPayloads,
                         FamilyEngagementService engagement,
                         FamilyInsightsService insights) {
        this.tenantRepository = tenantRepository;
        this.academicYearRepository = academicYearRepository;
        this.userRepository = userRepository;
        this.parentRepository = parentRepository;
        this.studentRepository = studentRepository;
        this.classSectionRepository = classSectionRepository;
        this.studentMetricRepository = studentMetricRepository;
        this.currentUserService = currentUserService;
        this.passwordEncoder = passwordEncoder;
        this.sessionPayloads = sessionPayloads;
        this.engagement = engagement;
        this.insights = insights;
    }

    // ─── Requests ───────────────────────────────────────────────────────────

    public record SignupRequest(String fullName, String email, String password, String pin, Boolean consent) {}

    public record ChildRequest(String firstName, String lastName, String gradeName, String username, String pin) {}

    public record ChildUpdate(String firstName, String lastName, String gradeName, String pin) {}

    public record PinChange(String currentPassword, String pin) {}

    public record PinCheck(String pin) {}

    // ─── Sign-up ────────────────────────────────────────────────────────────

    @Transactional
    public Map<String, Object> signup(SignupRequest req) {
        if (req == null || !Boolean.TRUE.equals(req.consent())) {
            throw FamilyException.badRequest(
                    "Please confirm you are the parent or guardian and agree to the privacy policy.");
        }
        String fullName = trim(req.fullName());
        if (fullName == null || fullName.length() < 2 || fullName.length() > 80) {
            throw FamilyException.badRequest("Enter your name.");
        }
        String email = User.normaliseEmail(req.email());
        if (email == null || !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") || email.length() > 120) {
            throw FamilyException.badRequest("Enter a valid email address.");
        }
        if (req.password() == null || req.password().length() < 8 || req.password().length() > 100) {
            throw FamilyException.badRequest("Choose a password of at least 8 characters.");
        }
        if (req.pin() == null || !PARENT_PIN.matcher(req.pin()).matches()) {
            throw FamilyException.badRequest("Choose a 4-digit parent PIN.");
        }
        if (userRepository.existsByEmail(email)) {
            throw FamilyException.conflict("An account with this email already exists. Sign in instead.");
        }

        String[] names = splitName(fullName);

        Tenant tenant = new Tenant();
        tenant.setId(UUID.randomUUID());
        tenant.setName(names[1].isEmpty() ? names[0] + "'s family" : names[1] + " family");
        // Not an address anyone visits; the column is unique and required.
        tenant.setSubdomain("family-" + tenant.getId().toString().replace("-", "").substring(0, 12));
        tenant.setActive(true);
        tenant.setTier(TenantTier.PARENT_APP_ONLY);
        tenant.setSchoolType(SchoolType.SECONDARY);
        tenant.setKind(TenantKind.FAMILY);
        tenant.setCreatedAt(Instant.now());
        tenant.setOnboardingCompleted(true);
        tenantRepository.save(tenant);

        int y = Year.now().getValue();
        AcademicYear year = new AcademicYear();
        year.setId(UUID.randomUUID());
        year.setTenantId(tenant.getId());
        year.setName(y + "-" + (y + 1));
        year.setStartDate(LocalDate.of(y, 1, 1));
        year.setEndDate(LocalDate.of(y + 1, 12, 31));
        year.setCurrent(true);
        academicYearRepository.save(year);

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setTenantId(tenant.getId());
        user.setAcademicYearId(year.getId());
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setFullName(fullName);
        user.setRole(UserRole.PARENT);
        user.setActive(true);
        user.setApprovalStatus(User.ApprovalStatus.APPROVED);
        user.setProfilePinHash(passwordEncoder.encode(req.pin()));
        userRepository.save(user);

        Parent parent = new Parent();
        parent.setId(UUID.randomUUID());
        parent.setTenantId(tenant.getId());
        parent.setAcademicYearId(year.getId());
        parent.setFirstName(names[0]);
        parent.setLastName(names[1]);
        parent.setEmail(email);
        parent.setUserId(user.getId());
        parentRepository.save(parent);

        return sessionPayloads.forUser(user);
    }

    // ─── Children ───────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> children(Authentication auth) {
        // Listing works for a school's parents too: their Home side shows each
        // child's card. Adding, changing and removing children stays family-only.
        Parent parent = currentUserService.getCurrentParent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a parent can do this."));
        return familyChildren(parent).stream()
                .sorted(Comparator.comparing(Student::getFirstName, String.CASE_INSENSITIVE_ORDER))
                .map(this::childView)
                .toList();
    }

    @Transactional
    public Map<String, Object> addChild(ChildRequest req, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        if (familyChildren(parent).size() >= MAX_CHILDREN) {
            throw FamilyException.badRequest("A family account can have up to " + MAX_CHILDREN + " children.");
        }
        String firstName = requireName(req.firstName(), "Enter your child's first name.");
        String lastName = trim(req.lastName()) == null ? parent.getLastName() : trim(req.lastName());
        String username = normaliseUsername(req.username());
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw FamilyException.badRequest(
                    "Usernames are 3-30 letters, numbers, dots or underscores, starting with a letter or number.");
        }
        if (userRepository.existsByEmail(username)) {
            throw FamilyException.conflict("That username is taken. Try adding a number, like " + username + "7.");
        }
        requireChildPin(req.pin());

        ClassSection section = sectionFor(parent, req.gradeName());

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setTenantId(parent.getTenantId());
        user.setAcademicYearId(parent.getAcademicYearId());
        user.setEmail(username);
        user.setPasswordHash(passwordEncoder.encode(req.pin()));
        user.setFullName((firstName + " " + (lastName == null ? "" : lastName)).trim());
        user.setRole(UserRole.STUDENT);
        user.setActive(true);
        user.setApprovalStatus(User.ApprovalStatus.APPROVED);
        userRepository.save(user);

        Student student = new Student();
        student.setId(UUID.randomUUID());
        student.setTenantId(parent.getTenantId());
        student.setAcademicYearId(parent.getAcademicYearId());
        student.setFirstName(firstName);
        student.setLastName(lastName == null ? "" : lastName);
        student.setClassSection(section);
        student.setUserId(user.getId());
        student.setAdmissionDate(LocalDate.now());
        student.getParents().add(parent);
        studentRepository.save(student);

        // Created now rather than on first use: redeeming a parent reward
        // requires the row to exist, and a new child should be able to.
        StudentMetric metric = new StudentMetric();
        metric.setId(UUID.randomUUID());
        metric.setStudent(student);
        metric.setTenantId(parent.getTenantId());
        metric.setAcademicYearId(parent.getAcademicYearId());
        metric.setSchoolXp(0);
        metric.setParentXp(0);
        metric.setActiveStreak(0);
        studentMetricRepository.save(metric);

        return childView(student);
    }

    @Transactional
    public Map<String, Object> updateChild(UUID studentId, ChildUpdate req, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        Student student = requireOwnChild(parent, studentId);
        User user = userRepository.findByIdAndTenantId(student.getUserId(), student.getTenantId())
                .orElseThrow(() -> FamilyException.badRequest("This child has no account."));

        if (req.firstName() != null) {
            student.setFirstName(requireName(req.firstName(), "Enter your child's first name."));
        }
        if (req.lastName() != null) {
            student.setLastName(req.lastName().trim());
        }
        if (req.gradeName() != null) {
            student.setClassSection(sectionFor(parent, req.gradeName()));
        }
        if (req.pin() != null && !req.pin().isBlank()) {
            requireChildPin(req.pin());
            user.setPasswordHash(passwordEncoder.encode(req.pin()));
            // A new PIN from the parent is also the way out of a lockout.
            user.setFailedSignIns(0);
            user.setLockedUntil(null);
        }
        user.setFullName((student.getFirstName() + " " + student.getLastName()).trim());
        userRepository.save(user);
        studentRepository.save(student);
        return childView(student);
    }

    /**
     * Takes a child off the family: their sign-in stops working and they leave
     * the parent's list. Their quests and rewards are kept, not deleted, so a
     * mistaken removal loses nothing; full deletion goes through the same
     * account-deletion request as every other account.
     */
    @Transactional
    public void removeChild(UUID studentId, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        Student student = requireOwnChild(parent, studentId);
        userRepository.findByIdAndTenantId(student.getUserId(), student.getTenantId()).ifPresent(u -> {
            u.setActive(false);
            userRepository.save(u);
        });
        student.getParents().remove(parent);
        studentRepository.save(student);
    }

    // ─── Switching profiles on one phone ────────────────────────────────────

    /** The parent opens a child's profile. No PIN: the parent is already signed in. */
    @Transactional(readOnly = true)
    public Map<String, Object> childSession(UUID studentId, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        Student student = requireOwnChild(parent, studentId);
        User child = userRepository.findByIdAndTenantId(student.getUserId(), student.getTenantId())
                .filter(User::isActive)
                .orElseThrow(() -> FamilyException.badRequest("This child's account is switched off."));
        return sessionPayloads.forUser(child);
    }

    /** A child hands the phone back: the parent's PIN opens the parent's profile. */
    @Transactional(noRollbackFor = FamilyException.class)
    public Map<String, Object> parentSession(PinCheck req, Authentication auth) {
        User childUser = currentUserService.getCurrentUser(auth)
                .orElseThrow(() -> FamilyException.forbidden("Not signed in."));
        requireFamilyTenant(childUser.getTenantId());
        Student student = currentUserService.getCurrentStudent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a child's profile can switch to a parent."));

        // Usually one parent; with two, the PIN says which one is taking the phone.
        List<User> parents = student.getParents().stream()
                .filter(p -> p.getTenantId().equals(childUser.getTenantId()) && p.getUserId() != null)
                .map(p -> userRepository.findByIdAndTenantId(p.getUserId(), childUser.getTenantId()).orElse(null))
                .filter(u -> u != null && u.isActive() && u.getProfilePinHash() != null)
                .toList();
        if (parents.isEmpty()) {
            throw FamilyException.forbidden("No parent on this account has a PIN set.");
        }

        for (User p : parents) {
            long minutes = FamilySignInGuard.minutesLocked(p.getPinLockedUntil());
            if (minutes > 0) {
                throw FamilyException.locked("Too many wrong PINs. Try again in " + minutes
                        + (minutes == 1 ? " minute." : " minutes."));
            }
        }

        String pin = req == null ? null : req.pin();
        if (pin != null && PARENT_PIN.matcher(pin).matches()) {
            for (User p : parents) {
                if (passwordEncoder.matches(pin, p.getProfilePinHash())) {
                    if (p.getPinFailedAttempts() != 0) {
                        p.setPinFailedAttempts(0);
                        userRepository.save(p);
                    }
                    return sessionPayloads.forUser(p);
                }
            }
        }

        for (User p : parents) {
            int failures = p.getPinFailedAttempts() + 1;
            if (failures >= MAX_PIN_FAILURES) {
                p.setPinLockedUntil(Instant.now().plus(PIN_LOCK));
                failures = 0;
            }
            p.setPinFailedAttempts(failures);
            userRepository.save(p);
        }
        throw FamilyException.wrongPin("That PIN isn't right.");
    }

    @Transactional
    public void changePin(PinChange req, Authentication auth) {
        Parent parent = requireFamilyParent(auth);
        User user = userRepository.findByIdAndTenantId(parent.getUserId(), parent.getTenantId())
                .orElseThrow(() -> FamilyException.forbidden("Not signed in."));
        if (req == null || req.currentPassword() == null
                || !passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw FamilyException.wrongPin("Your password isn't right.");
        }
        if (req.pin() == null || !PARENT_PIN.matcher(req.pin()).matches()) {
            throw FamilyException.badRequest("Choose a 4-digit parent PIN.");
        }
        user.setProfilePinHash(passwordEncoder.encode(req.pin()));
        user.setPinFailedAttempts(0);
        user.setPinLockedUntil(null);
        userRepository.save(user);
    }

    // ─── Helpers ────────────────────────────────────────────────────────────

    private Parent requireFamilyParent(Authentication auth) {
        Parent parent = currentUserService.getCurrentParent(auth)
                .orElseThrow(() -> FamilyException.forbidden("Only a parent can do this."));
        requireFamilyTenant(parent.getTenantId());
        return parent;
    }

    /** Family endpoints do nothing for a school: a school's children are the school's to manage. */
    private void requireFamilyTenant(UUID tenantId) {
        boolean family = tenantId != null
                && tenantRepository.findById(tenantId).map(Tenant::isFamily).orElse(false);
        if (!family) {
            throw FamilyException.forbidden("This is only available on family accounts.");
        }
    }

    private List<Student> familyChildren(Parent parent) {
        return studentRepository.findByParentsContaining(parent).stream()
                .filter(s -> s.getTenantId().equals(parent.getTenantId()))
                .toList();
    }

    private Student requireOwnChild(Parent parent, UUID studentId) {
        return familyChildren(parent).stream()
                .filter(s -> s.getId().equals(studentId))
                .findFirst()
                .orElseThrow(() -> FamilyException.forbidden("That child isn't on your account."));
    }

    private ClassSection sectionFor(Parent parent, String rawGrade) {
        String grade = trim(rawGrade);
        if (grade == null) {
            grade = "Home";
        }
        if (grade.length() > 40) {
            throw FamilyException.badRequest("Keep the class to 40 characters, like \"Class 6\".");
        }
        String gradeName = grade;
        Optional<ClassSection> existing = classSectionRepository
                .findByTenantIdAndGradeNameAndSectionName(parent.getTenantId(), gradeName, HOME_SECTION);
        if (existing.isPresent()) {
            return existing.get();
        }
        ClassSection section = new ClassSection();
        section.setId(UUID.randomUUID());
        section.setTenantId(parent.getTenantId());
        section.setAcademicYearId(parent.getAcademicYearId());
        section.setGradeName(gradeName);
        section.setSectionName(HOME_SECTION);
        return classSectionRepository.save(section);
    }

    private Map<String, Object> childView(Student s) {
        Map<String, Object> m = new HashMap<>();
        m.put("id", s.getId());
        m.put("firstName", s.getFirstName());
        m.put("lastName", s.getLastName());
        m.put("gradeName", s.getClassSection() == null ? null : s.getClassSection().getGradeName());
        User u = s.getUserId() == null ? null : userRepository.findByIdAndTenantId(s.getUserId(), s.getTenantId()).orElse(null);
        m.put("username", u == null ? null : u.getEmail());
        StudentMetric metric = studentMetricRepository.findByStudentId(s.getId()).orElse(null);
        int xp = metric == null ? 0
                : (metric.getSchoolXp() == null ? 0 : metric.getSchoolXp())
                + (metric.getParentXp() == null ? 0 : metric.getParentXp());
        m.put("xp", xp);
        // Level, streak, balance, what is waiting, the week and top interests -- the parent's home cards.
        m.putAll(insights.card(s));
        return m;
    }

    private static void requireChildPin(String pin) {
        if (pin == null || !CHILD_PIN.matcher(pin).matches()) {
            throw FamilyException.badRequest("The PIN must be 4 to 6 digits.");
        }
    }

    private static String requireName(String raw, String message) {
        String name = trim(raw);
        if (name == null || name.length() > 60) {
            throw FamilyException.badRequest(message);
        }
        return name;
    }

    private static String normaliseUsername(String raw) {
        String t = trim(raw);
        return t == null ? null : t.toLowerCase(java.util.Locale.ROOT);
    }

    private static String trim(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private static String[] splitName(String fullName) {
        String[] parts = fullName.trim().split("\\s+", 2);
        return new String[] { parts[0], parts.length > 1 ? parts[1] : "" };
    }
}
