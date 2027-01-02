package com.concept.access.app;

import com.concept.access.data.SchoolRole;
import com.concept.access.data.SchoolRoleAccess;
import com.concept.access.data.SchoolRoleAccessRepository;
import com.concept.access.data.SchoolRoleRepository;
import com.concept.access.data.UserSchoolRole;
import com.concept.access.data.UserSchoolRoleRepository;
import com.concept.access.domain.AccessLevel;
import com.concept.access.domain.CustomRole;
import com.concept.access.domain.Feature;
import com.concept.access.domain.MenuGroup;
import com.concept.access.domain.RoleReach;
import com.concept.access.domain.SchoolCapabilities;
import com.concept.common.AuditLogService;
import com.concept.staff.app.StaffInvite;
import com.concept.staff.app.StaffService;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Roles a school makes for itself: creating them, choosing their pages, and
 * putting staff in and out of them.
 *
 * <p>Fixed rules, whatever the form sends:
 * <ul>
 *   <li>A person's account must match the role's reach: whole-school roles hold
 *       admin accounts, own-classes roles hold teacher accounts.</li>
 *   <li>An admin cannot put themselves in a role: they would lose this screen
 *       and could not undo it.</li>
 *   <li>The school always keeps at least one full admin.</li>
 *   <li>A role with people in it cannot be deleted; they are moved out first,
 *       so nobody's access changes without the admin choosing it.</li>
 * </ul>
 */
@Service
public class CustomRoleService {

    public record Member(UUID userId, String name, String email) {
    }

    /** One page's line on a role's screen. */
    public record PageChoice(String key, String label, boolean child, String level) {
    }

    public record PageSection(String label, List<PageChoice> pages) {
    }

    public record RoleSummary(UUID id, String name, String reach, String reachLabel, int pageCount,
                              List<Member> members) {
    }

    /** Someone the admin could put in a role: staff with the right kind of account, in no role yet. */
    public record Candidate(UUID userId, String name, String email) {
    }

    public record Invited(UUID userId, String temporaryPassword, boolean emailed) {
    }

    private final SchoolRoleRepository roles;
    private final SchoolRoleAccessRepository access;
    private final UserSchoolRoleRepository memberships;
    private final UserRepository users;
    private final StaffService staff;
    private final AccessPolicyService policies;
    private final AuditLogService audit;
    private final TenantRepository tenants;
    private PersonalAccessService personalAccess;

    /** Set by Spring; optional so tests that build this by hand need not supply it. */
    @Autowired(required = false)
    void setPersonalAccess(PersonalAccessService personalAccess) {
        this.personalAccess = personalAccess;
    }
    private final Clock clock;

    @Autowired
    public CustomRoleService(SchoolRoleRepository roles, SchoolRoleAccessRepository access,
                             UserSchoolRoleRepository memberships, UserRepository users, StaffService staff,
                             AccessPolicyService policies, AuditLogService audit, TenantRepository tenants) {
        this(roles, access, memberships, users, staff, policies, audit, tenants, Clock.systemUTC());
    }

    CustomRoleService(SchoolRoleRepository roles, SchoolRoleAccessRepository access,
                      UserSchoolRoleRepository memberships, UserRepository users, StaffService staff,
                      AccessPolicyService policies, AuditLogService audit, TenantRepository tenants, Clock clock) {
        this.tenants = tenants;
        this.roles = roles;
        this.access = access;
        this.memberships = memberships;
        this.users = users;
        this.staff = staff;
        this.policies = policies;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<RoleSummary> list(UUID tenantId) {
        List<SchoolRole> stored = roles.findByTenantIdOrderByNameAsc(tenantId);
        Map<UUID, List<Member>> members = membersByRole(tenantId);
        List<RoleSummary> out = new ArrayList<>();
        for (SchoolRole role : stored) {
            CustomRole domain = policies.toDomain(role);
            out.add(new RoleSummary(role.getId(), domain.name(), domain.reach().name(), domain.reach().label(),
                    domain.grants().size(), members.getOrDefault(role.getId(), List.of())));
        }
        return List.copyOf(out);
    }

    @Transactional(readOnly = true)
    public RoleSummary get(UUID tenantId, UUID roleId) {
        return list(tenantId).stream().filter(r -> r.id().equals(roleId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("That role is not in your school."));
    }

    /** The role's pages, grouped as the menu groups them, with what each is set to. */
    @Transactional(readOnly = true)
    public List<PageSection> pages(UUID tenantId, UUID roleId) {
        CustomRole role = policies.toDomain(find(tenantId, roleId));
        SchoolCapabilities school = policies.capabilitiesOf(tenantId);
        List<PageSection> sections = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            List<PageChoice> pages = new ArrayList<>();
            for (Feature feature : CustomRole.grantable(role.reach())) {
                if (feature.group() != group || !feature.visibleTo(role.reach().base(), school)) {
                    continue;
                }
                String label = feature.parent()
                        .map(p -> p.labelFor(role.reach().base()) + " · " + feature.labelFor(role.reach().base()))
                        .orElse(feature.labelFor(role.reach().base()));
                pages.add(new PageChoice(feature.name(), label, feature.parent().isPresent(),
                        role.levelFor(feature).name()));
            }
            if (!pages.isEmpty()) {
                sections.add(new PageSection(group.label(), List.copyOf(pages)));
            }
        }
        return List.copyOf(sections);
    }

    /** Staff who could go into this role: the right kind of account, not in a role, and not the admin doing it. */
    @Transactional(readOnly = true)
    public List<Candidate> candidates(UUID tenantId, UUID roleId, UUID actingAdminId) {
        RoleReach reach = reachOf(find(tenantId, roleId));
        Set<UUID> inARole = memberships.findByTenantId(tenantId).stream()
                .map(UserSchoolRole::getUserId).collect(Collectors.toSet());
        return users.findByTenantIdAndRoleIn(tenantId, List.of(accountRole(reach))).stream()
                .filter(User::isActive)
                .filter(u -> !inARole.contains(u.getId()) && !u.getId().equals(actingAdminId))
                .sorted(Comparator.comparing(u -> String.valueOf(u.getFullName()).toLowerCase()))
                .map(u -> new Candidate(u.getId(), u.getFullName(), u.getEmail()))
                .toList();
    }

    @Transactional
    public UUID create(Authentication authentication, User admin, String name, String reachName) {
        RoleReach reach = RoleReach.fromName(reachName)
                .orElseThrow(() -> new IllegalArgumentException("Choose whether the role reaches the whole school or only its own classes."));
        String cleaned = CustomRole.cleanName(name);
        if (roles.existsByTenantIdAndNameIgnoreCase(admin.getTenantId(), cleaned)) {
            throw new IllegalArgumentException("Your school already has a role called " + cleaned + ".");
        }
        SchoolRole role = roles.save(new SchoolRole(admin.getTenantId(), cleaned, reach.name(), clock.instant(),
                admin.getId()));
        audit.log(authentication, "ROLE_CREATED", "SCHOOL_ROLE", role.getId(),
                cleaned + " (" + reach.label().toLowerCase() + ")");
        return role.getId();
    }

    /**
     * Replaces the role's pages with those submitted. Pages the role cannot
     * hold, and unknown levels, are ignored; off stores no row.
     *
     * @return how many pages changed
     */
    @Transactional
    public int savePages(Authentication authentication, User admin, UUID roleId, Map<String, String> submitted) {
        SchoolRole stored = find(admin.getTenantId(), roleId);
        CustomRole before = policies.toDomain(stored);
        Map<Feature, AccessLevel> wanted = new EnumMap<>(Feature.class);
        submitted.forEach((key, value) -> Feature.fromKey(key).ifPresent(feature ->
                AccessLevel.fromName(value).ifPresent(level -> wanted.put(feature, level))));
        CustomRole after = new CustomRole(stored.getId(), stored.getName(), before.reach(), wanted);

        access.deleteByRoleId(stored.getId());
        access.flush();
        after.grants().forEach((feature, level) ->
                access.save(new SchoolRoleAccess(stored.getId(), feature.name(), level.name())));
        stored.touch(clock.instant());

        List<String> changes = new ArrayList<>();
        for (Feature feature : CustomRole.grantable(before.reach())) {
            AccessLevel was = before.levelFor(feature);
            AccessLevel now = after.levelFor(feature);
            if (was != now) {
                changes.add(feature.labelFor(before.reach().base()) + ": " + was.label() + " → " + now.label());
            }
        }
        if (!changes.isEmpty()) {
            audit.log(authentication, "PERMISSIONS_UPDATED", "SCHOOL_ROLE", stored.getId(),
                    stored.getName() + " — " + String.join("; ", changes));
        }
        return changes.size();
    }

    @Transactional
    public void rename(Authentication authentication, User admin, UUID roleId, String name) {
        SchoolRole stored = find(admin.getTenantId(), roleId);
        String cleaned = CustomRole.cleanName(name);
        if (cleaned.equals(stored.getName())) {
            return;
        }
        if (!cleaned.equalsIgnoreCase(stored.getName())
                && roles.existsByTenantIdAndNameIgnoreCase(admin.getTenantId(), cleaned)) {
            throw new IllegalArgumentException("Your school already has a role called " + cleaned + ".");
        }
        String old = stored.getName();
        stored.rename(cleaned, clock.instant());
        audit.log(authentication, "ROLE_RENAMED", "SCHOOL_ROLE", stored.getId(), old + " → " + cleaned);
    }

    @Transactional
    public void delete(Authentication authentication, User admin, UUID roleId) {
        SchoolRole stored = find(admin.getTenantId(), roleId);
        if (memberships.countByRoleId(stored.getId()) > 0) {
            throw new IllegalArgumentException("Move everyone out of " + stored.getName() + " before deleting it.");
        }
        access.deleteByRoleId(stored.getId());
        roles.delete(stored);
        roles.flush();
        audit.log(authentication, "ROLE_DELETED", "SCHOOL_ROLE", stored.getId(), stored.getName());
    }

    /**
     * Puts an existing staff member in the role. Their own exceptions are
     * cleared: they were set against their old role.
     *
     * @return whether they had exceptions that were cleared
     */
    @Transactional
    public boolean assign(Authentication authentication, User admin, UUID roleId, UUID userId) {
        SchoolRole stored = find(admin.getTenantId(), roleId);
        RoleReach reach = reachOf(stored);
        User person = staffMember(admin.getTenantId(), userId);
        if (person.getId().equals(admin.getId())) {
            throw new IllegalArgumentException("You can't put yourself in a role: you would lose this screen.");
        }
        if (person.getRole() != accountRole(reach)) {
            throw new IllegalArgumentException(person.getFullName() + " has a " + person.getRole().name().toLowerCase()
                    + " account, and " + stored.getName() + " is for " + accountRole(reach).name().toLowerCase()
                    + " accounts.");
        }
        if (reach == RoleReach.WHOLE_SCHOOL && fullAdmins(admin.getTenantId(), person.getId()) == 0) {
            throw new IllegalArgumentException("Your school needs at least one full admin.");
        }
        memberships.findByUserIdAndTenantId(person.getId(), admin.getTenantId()).ifPresent(memberships::delete);
        memberships.flush();
        memberships.save(new UserSchoolRole(person.getId(), admin.getTenantId(), stored.getId(), clock.instant(),
                admin.getId()));
        audit.log(authentication, "ROLE_ASSIGNED", "User", person.getId(),
                person.getFullName() + " → " + stored.getName());
        return clearExceptions(admin.getTenantId(), person.getId());
    }

    /**
     * Invites a new staff member straight into the role, in one step: the
     * account is made with the kind the role needs, then put in the role. They
     * never hold a full admin's access, not even for a moment.
     */
    @Transactional
    public Invited invite(Authentication authentication, User admin, UUID roleId, String fullName, String email,
                          UUID academicYearId) {
        SchoolRole stored = find(admin.getTenantId(), roleId);
        RoleReach reach = reachOf(stored);
        String schoolName = tenants.findById(admin.getTenantId()).map(Tenant::getName).orElse(null);
        StaffInvite invite = staff.inviteStaff(fullName, email, accountRole(reach), schoolName,
                admin.getTenantId(), academicYearId, authentication);
        memberships.save(new UserSchoolRole(invite.id(), admin.getTenantId(), stored.getId(), clock.instant(),
                admin.getId()));
        audit.log(authentication, "ROLE_ASSIGNED", "User", invite.id(),
                fullName + " → " + stored.getName() + " (invited)");
        return new Invited(invite.id(), invite.temporaryPassword(), invite.emailed());
    }

    /**
     * Takes the person out of their role: they go back to being a full admin,
     * or a regular teacher. Their own exceptions go with the role.
     *
     * @return whether they had exceptions that were cleared
     */
    @Transactional
    public boolean remove(Authentication authentication, User admin, UUID userId) {
        User person = staffMember(admin.getTenantId(), userId);
        UserSchoolRole membership = memberships.findByUserIdAndTenantId(person.getId(), admin.getTenantId())
                .orElseThrow(() -> new IllegalArgumentException(person.getFullName() + " is not in a role."));
        String roleName = roles.findByIdAndTenantId(membership.getRoleId(), admin.getTenantId())
                .map(SchoolRole::getName).orElse("their role");
        memberships.delete(membership);
        audit.log(authentication, "ROLE_REMOVED", "User", person.getId(),
                person.getFullName() + " left " + roleName + " (now a "
                        + (person.getRole() == UserRole.ADMIN ? "full admin" : "regular teacher") + ")");
        return clearExceptions(admin.getTenantId(), person.getId());
    }

    private boolean clearExceptions(UUID tenantId, UUID userId) {
        return personalAccess != null && personalAccess.clearFor(tenantId, userId);
    }

    private SchoolRole find(UUID tenantId, UUID roleId) {
        if (roleId == null) {
            throw new IllegalArgumentException("That role is not in your school.");
        }
        return roles.findByIdAndTenantId(roleId, tenantId)
                .orElseThrow(() -> new IllegalArgumentException("That role is not in your school."));
    }

    private User staffMember(UUID tenantId, UUID userId) {
        return users.findByTenantIdAndRoleIn(tenantId, List.of(UserRole.ADMIN, UserRole.TEACHER)).stream()
                .filter(u -> u.getId().equals(userId))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("That person is not on your school's staff."));
    }

    /** Admin accounts in the school that are not in a role, leaving one person out. */
    private long fullAdmins(UUID tenantId, UUID leavingOut) {
        Set<UUID> inARole = memberships.findByTenantId(tenantId).stream()
                .map(UserSchoolRole::getUserId).collect(Collectors.toSet());
        return users.findByTenantIdAndRoleIn(tenantId, List.of(UserRole.ADMIN)).stream()
                .filter(User::isActive)
                .filter(u -> !u.getId().equals(leavingOut) && !inARole.contains(u.getId()))
                .count();
    }

    private Map<UUID, List<Member>> membersByRole(UUID tenantId) {
        Map<UUID, User> byId = users.findByTenantIdAndRoleIn(tenantId, List.of(UserRole.ADMIN, UserRole.TEACHER))
                .stream().collect(Collectors.toMap(User::getId, u -> u));
        Map<UUID, List<Member>> out = new LinkedHashMap<>();
        for (UserSchoolRole m : memberships.findByTenantId(tenantId)) {
            User u = byId.get(m.getUserId());
            if (u != null) {
                out.computeIfAbsent(m.getRoleId(), k -> new ArrayList<>())
                        .add(new Member(u.getId(), u.getFullName(), u.getEmail()));
            }
        }
        out.values().forEach(list -> list.sort(Comparator.comparing(x -> String.valueOf(x.name()).toLowerCase())));
        return out;
    }

    private static RoleReach reachOf(SchoolRole role) {
        return RoleReach.fromName(role.getReach()).orElse(RoleReach.OWN_CLASSES);
    }

    private static UserRole accountRole(RoleReach reach) {
        return UserRole.valueOf(reach.base().name());
    }
}
