package com.concept.access.app;

import com.concept.access.data.RoleFeatureAccess;
import com.concept.access.data.RoleFeatureAccessRepository;
import com.concept.access.data.SchoolRole;
import com.concept.access.data.SchoolRoleAccess;
import com.concept.access.data.SchoolRoleAccessRepository;
import com.concept.access.data.SchoolRoleRepository;
import com.concept.access.data.UserFeatureAccess;
import com.concept.access.data.UserFeatureAccessRepository;
import com.concept.access.data.UserSchoolRoleRepository;
import com.concept.access.domain.AccessLevel;
import com.concept.access.domain.CustomRole;
import com.concept.access.domain.RoleReach;
import com.concept.access.domain.AccessPolicy;
import com.concept.access.domain.Feature;
import com.concept.access.domain.MenuGroup;
import com.concept.access.domain.SchoolCapabilities;
import com.concept.access.domain.StaffRole;
import com.concept.common.AuditLogService;
import com.concept.tenant.SchoolType;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Each school's Roles &amp; permissions: reading the policy, showing it as a
 * grid, and saving an admin's changes.
 */
@Service
public class AccessPolicyService {

    /** The roles an admin can limit. Admins always keep everything. */
    public static final List<StaffRole> EDITABLE_ROLES = List.of(StaffRole.PRINCIPAL, StaffRole.TEACHER);

    public record Cell(String role, boolean included, boolean editable, String level, String levelLabel) {
    }

    public record Row(String key, String label, boolean child, List<Cell> cells) {
        public Cell cellFor(String role) {
            return cells.stream().filter(c -> c.role().equals(role)).findFirst().orElseThrow();
        }
    }

    public record Section(String label, List<Row> rows) {
    }

    private final RoleFeatureAccessRepository rows;
    private final SchoolRoleRepository schoolRoles;
    private final SchoolRoleAccessRepository schoolRoleAccess;
    private final UserSchoolRoleRepository memberships;
    private final UserFeatureAccessRepository personal;
    private final TenantRepository tenants;
    private final AuditLogService audit;
    private final Clock clock;

    @Autowired
    public AccessPolicyService(RoleFeatureAccessRepository rows, SchoolRoleRepository schoolRoles,
                               SchoolRoleAccessRepository schoolRoleAccess, UserSchoolRoleRepository memberships,
                               UserFeatureAccessRepository personal, TenantRepository tenants,
                               AuditLogService audit) {
        this(rows, schoolRoles, schoolRoleAccess, memberships, personal, tenants, audit, Clock.systemUTC());
    }

    AccessPolicyService(RoleFeatureAccessRepository rows, SchoolRoleRepository schoolRoles,
                        SchoolRoleAccessRepository schoolRoleAccess, UserSchoolRoleRepository memberships,
                        UserFeatureAccessRepository personal, TenantRepository tenants, AuditLogService audit,
                        Clock clock) {
        this.personal = personal;
        this.rows = rows;
        this.schoolRoles = schoolRoles;
        this.schoolRoleAccess = schoolRoleAccess;
        this.memberships = memberships;
        this.tenants = tenants;
        this.audit = audit;
        this.clock = clock;
    }

    /**
     * The policy this person works under: their role's -- their custom role if
     * they are in one whose reach matches their account, otherwise their
     * school's policy for their account's role -- with their own exceptions on
     * top.
     */
    @Transactional(readOnly = true)
    public AccessPolicy policyFor(User user) {
        AccessPolicy role = rolePolicyFor(user);
        Optional<StaffRole> staffRole = staffRoleOf(user);
        if (staffRole.isEmpty()) {
            return role;
        }
        return role.withPersonal(staffRole.get(), personalChoices(user));
    }

    /** What this person's role gives them, before their own exceptions. */
    @Transactional(readOnly = true)
    public AccessPolicy rolePolicyFor(User user) {
        if (user == null) {
            return AccessPolicy.DEFAULT;
        }
        return customRoleOf(user).map(AccessPolicy::forCustomRole)
                .orElseGet(() -> policyFor(user.getTenantId()));
    }

    /** This person's stored exceptions. Unknown pages or levels are dropped. */
    @Transactional(readOnly = true)
    public Map<Feature, AccessLevel> personalChoices(User user) {
        Map<Feature, AccessLevel> choices = new EnumMap<>(Feature.class);
        if (user == null || user.getId() == null || user.getTenantId() == null) {
            return choices;
        }
        for (UserFeatureAccess row : personal.findByUserIdAndTenantId(user.getId(), user.getTenantId())) {
            Feature.fromKey(row.getFeatureKey()).ifPresent(feature ->
                    AccessLevel.fromName(row.getAccessLevel()).ifPresent(level -> choices.put(feature, level)));
        }
        return choices;
    }

    static Optional<StaffRole> staffRoleOf(User user) {
        return user == null || user.getRole() == null ? Optional.empty() : StaffRole.from(user.getRole().name());
    }

    /**
     * The custom role this person is in. A membership whose role was built on a
     * different kind of account is ignored: the account's own role then
     * applies, which is what the rest of the server enforces anyway.
     */
    @Transactional(readOnly = true)
    public Optional<CustomRole> customRoleOf(User user) {
        if (user == null || user.getId() == null || user.getTenantId() == null || user.getRole() == null) {
            return Optional.empty();
        }
        return memberships.findByUserIdAndTenantId(user.getId(), user.getTenantId())
                .flatMap(m -> schoolRoles.findByIdAndTenantId(m.getRoleId(), user.getTenantId()))
                .map(this::toDomain)
                .filter(role -> role.reach().base().name().equals(user.getRole().name()));
    }

    /** A stored role with its pages, as the domain sees it. Unknown pages or levels are dropped. */
    CustomRole toDomain(SchoolRole stored) {
        Map<Feature, AccessLevel> grants = new EnumMap<>(Feature.class);
        for (SchoolRoleAccess row : schoolRoleAccess.findByRoleId(stored.getId())) {
            Feature.fromKey(row.getFeatureKey()).ifPresent(feature ->
                    AccessLevel.fromName(row.getAccessLevel()).ifPresent(level -> grants.put(feature, level)));
        }
        RoleReach reach = RoleReach.fromName(stored.getReach()).orElse(RoleReach.OWN_CLASSES);
        return new CustomRole(stored.getId(), stored.getName(), reach, grants);
    }

    @Transactional(readOnly = true)
    public AccessPolicy policyFor(UUID tenantId) {
        if (tenantId == null) {
            return AccessPolicy.DEFAULT;
        }
        Map<StaffRole, Map<Feature, AccessLevel>> stored = new EnumMap<>(StaffRole.class);
        for (RoleFeatureAccess row : rows.findByTenantId(tenantId)) {
            Optional<StaffRole> role = StaffRole.from(row.getRole());
            Optional<Feature> feature = Feature.fromKey(row.getFeatureKey());
            Optional<AccessLevel> level = AccessLevel.fromName(row.getAccessLevel());
            if (role.isPresent() && feature.isPresent() && level.isPresent()) {
                stored.computeIfAbsent(role.get(), r -> new EnumMap<>(Feature.class))
                        .put(feature.get(), level.get());
            }
        }
        return AccessPolicy.of(stored);
    }

    @Transactional(readOnly = true)
    public SchoolCapabilities capabilitiesOf(UUID tenantId) {
        SchoolType type = tenantId == null ? null : tenants.findById(tenantId)
                .map(Tenant::getSchoolType)
                .orElse(null);
        return type == null
                ? SchoolCapabilities.FULL
                : new SchoolCapabilities(type.hasSyllabus(), type.hasExamScores(),
                        type == SchoolType.PRESCHOOL || type == SchoolType.K10);
    }

    /** Whether this staff member's request may go ahead. Non-staff are not this policy's business. */
    @Transactional(readOnly = true)
    public boolean permits(User user, String path, String httpMethod) {
        Optional<StaffRole> role = user == null || user.getRole() == null
                ? Optional.empty()
                : StaffRole.from(user.getRole().name());
        if (role.isEmpty()) {
            return true;
        }
        return policyFor(user)
                .permits(role.get(), capabilitiesOf(user.getTenantId()), path, httpMethod);
    }

    /**
     * Every menu item's level for this staff member, by item key, for the app:
     * it hides what is off, so a teacher is not shown a screen the server will
     * refuse. Empty for anyone who is not staff.
     */
    @Transactional(readOnly = true)
    public Map<String, String> levelsFor(User user) {
        Optional<StaffRole> role = user == null || user.getRole() == null
                ? Optional.empty()
                : StaffRole.from(user.getRole().name());
        if (role.isEmpty()) {
            return Map.of();
        }
        AccessPolicy policy = policyFor(user);
        SchoolCapabilities school = capabilitiesOf(user.getTenantId());
        Map<String, String> levels = new LinkedHashMap<>();
        for (Feature feature : Feature.values()) {
            levels.put(feature.name(), policy.levelFor(role.get(), school, feature).name());
        }
        return levels;
    }

    /** The grid for one role: only the pages that role has, so the admin is not shown rows with nothing to choose. */
    @Transactional(readOnly = true)
    public List<Section> grid(UUID tenantId, StaffRole role) {
        List<Section> filtered = new ArrayList<>();
        for (Section section : grid(tenantId)) {
            List<Row> kept = section.rows().stream().filter(r -> r.cellFor(role.name()).included()).toList();
            if (!kept.isEmpty()) {
                filtered.add(new Section(section.label(), kept));
            }
        }
        return List.copyOf(filtered);
    }

    @Transactional(readOnly = true)
    public List<Section> grid(UUID tenantId) {
        AccessPolicy policy = policyFor(tenantId);
        SchoolCapabilities school = capabilitiesOf(tenantId);
        List<Section> sections = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            List<Row> groupRows = new ArrayList<>();
            for (Feature feature : Feature.values()) {
                // Pages only admins have are left out: there is nothing to choose for them.
                if (feature.group() != group || feature.path().isEmpty()
                        || EDITABLE_ROLES.stream().noneMatch(r -> feature.visibleTo(r, school))) {
                    continue;
                }
                List<Cell> cells = new ArrayList<>();
                for (StaffRole role : EDITABLE_ROLES) {
                    boolean included = feature.visibleTo(role, school);
                    AccessLevel level = policy.levelFor(role, school, feature);
                    cells.add(new Cell(role.name(), included, included && AccessPolicy.isEditable(role, feature),
                            level.name(), level.label()));
                }
                String label = feature.parent()
                        .map(p -> p.labelFor(StaffRole.ADMIN) + " · " + feature.labelFor(StaffRole.ADMIN))
                        .orElse(feature.labelFor(StaffRole.ADMIN));
                groupRows.add(new Row(feature.name(), label, feature.parent().isPresent(), List.copyOf(cells)));
            }
            if (!groupRows.isEmpty()) {
                sections.add(new Section(group.label(), List.copyOf(groupRows)));
            }
        }
        return List.copyOf(sections);
    }

    /**
     * Replaces one role's limits with the levels submitted.
     *
     * <p>Only cells an admin may edit are read; a level above the role's
     * starting level, or for an item the role does not have, is ignored rather
     * than stored, so a hand-edited form cannot grant anything. FULL stores no
     * row: it is the starting level.
     *
     * @param submitted feature key to level name, as the form sends them
     * @return how many items changed, for the confirmation message
     */
    @Transactional
    public int saveRole(Authentication authentication, User admin, StaffRole role, Map<String, String> submitted) {
        if (!EDITABLE_ROLES.contains(role)) {
            throw new IllegalArgumentException("Admins always have full access.");
        }
        UUID tenantId = admin.getTenantId();
        AccessPolicy before = policyFor(tenantId);
        SchoolCapabilities school = capabilitiesOf(tenantId);

        Map<Feature, AccessLevel> limits = new LinkedHashMap<>();
        submitted.forEach((key, value) -> Feature.fromKey(key).ifPresent(feature ->
                AccessLevel.fromName(value).ifPresent(level -> {
                    if (AccessPolicy.isEditable(role, feature) && level != AccessLevel.FULL) {
                        limits.put(feature, level);
                    }
                })));

        rows.deleteByTenantIdAndRole(tenantId, role.name());
        rows.flush();
        Instant now = clock.instant();
        limits.forEach((feature, level) -> rows.save(
                new RoleFeatureAccess(tenantId, role.name(), feature.name(), level.name(), now, admin.getId())));

        AccessPolicy after = AccessPolicy.of(Map.of(role, limits));
        List<String> changes = new ArrayList<>();
        for (Feature feature : Feature.values()) {
            if (!AccessPolicy.isEditable(role, feature)) {
                continue;
            }
            AccessLevel was = before.levelFor(role, school, feature);
            AccessLevel after2 = after.levelFor(role, school, feature);
            if (was != after2) {
                changes.add(feature.labelFor(role) + ": " + was.label() + " → " + after2.label());
            }
        }
        if (!changes.isEmpty()) {
            audit.log(authentication, "PERMISSIONS_UPDATED", "ROLE", null,
                    capitalised(role) + " — " + String.join("; ", changes));
        }
        return changes.size();
    }

    private static String capitalised(StaffRole role) {
        String n = role.name().toLowerCase();
        return Character.toUpperCase(n.charAt(0)) + n.substring(1);
    }
}
