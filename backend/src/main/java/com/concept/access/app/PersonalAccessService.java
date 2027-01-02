package com.concept.access.app;

import com.concept.access.data.UserFeatureAccess;
import com.concept.access.data.UserFeatureAccessRepository;
import com.concept.access.domain.AccessLevel;
import com.concept.access.domain.AccessPolicy;
import com.concept.access.domain.CustomRole;
import com.concept.access.domain.Feature;
import com.concept.access.domain.MenuGroup;
import com.concept.access.domain.SchoolCapabilities;
import com.concept.access.domain.StaffRole;
import com.concept.common.AuditLogService;
import com.concept.user.User;
import com.concept.user.UserRepository;
import com.concept.user.UserRole;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Exceptions for one person: a page set differently for them than for the rest
 * of their role.
 *
 * <p>Only people who follow a role can have them -- principals, teachers and
 * members of a custom role. A full admin already has everything.
 */
@Service
public class PersonalAccessService {

    /** The value a page's select sends to mean "follow their role". */
    public static final String FOLLOW_ROLE = "ROLE";

    public record Person(UUID userId, String name, String email, String roleLabel, int exceptions) {
    }

    /** One page's line on a person's screen: what their role gives, and what is set for them. */
    public record PersonalPage(String key, String label, boolean child, String roleLevelLabel, String choice) {
    }

    public record PersonalSection(String label, List<PersonalPage> pages) {
    }

    private final UserFeatureAccessRepository rows;
    private final UserRepository users;
    private final AccessPolicyService policies;
    private final AuditLogService audit;
    private final Clock clock;

    @Autowired
    public PersonalAccessService(UserFeatureAccessRepository rows, UserRepository users,
                                 AccessPolicyService policies, AuditLogService audit) {
        this(rows, users, policies, audit, Clock.systemUTC());
    }

    PersonalAccessService(UserFeatureAccessRepository rows, UserRepository users, AccessPolicyService policies,
                          AuditLogService audit, Clock clock) {
        this.rows = rows;
        this.users = users;
        this.policies = policies;
        this.audit = audit;
        this.clock = clock;
    }

    /** Everyone who can have exceptions, by role then name. */
    @Transactional(readOnly = true)
    public List<Person> people(UUID tenantId) {
        Map<UUID, Long> counts = rows.findByTenantId(tenantId).stream()
                .collect(Collectors.groupingBy(UserFeatureAccess::getUserId, Collectors.counting()));
        List<Person> out = new ArrayList<>();
        for (User u : staff(tenantId)) {
            Optional<String> label = roleLabel(u);
            label.ifPresent(l -> out.add(new Person(u.getId(), u.getFullName(), u.getEmail(), l,
                    counts.getOrDefault(u.getId(), 0L).intValue())));
        }
        out.sort(Comparator.comparing(Person::roleLabel)
                .thenComparing(p -> String.valueOf(p.name()).toLowerCase()));
        return List.copyOf(out);
    }

    @Transactional(readOnly = true)
    public Person person(UUID tenantId, UUID userId) {
        return people(tenantId).stream().filter(p -> p.userId().equals(userId)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Exceptions are for principals, teachers and people in a custom role."));
    }

    /** The pages this person could have set differently, with their role's level beside each. */
    @Transactional(readOnly = true)
    public List<PersonalSection> pages(UUID tenantId, UUID userId) {
        User user = editable(tenantId, userId);
        StaffRole role = AccessPolicyService.staffRoleOf(user).orElseThrow();
        AccessPolicy rolePolicy = policies.rolePolicyFor(user);
        Map<Feature, AccessLevel> mine = policies.personalChoices(user);
        SchoolCapabilities school = policies.capabilitiesOf(tenantId);
        List<PersonalSection> sections = new ArrayList<>();
        for (MenuGroup group : MenuGroup.values()) {
            List<PersonalPage> pages = new ArrayList<>();
            for (Feature feature : Feature.values()) {
                if (feature.group() != group || !feature.visibleTo(role, school)
                        || !rolePolicy.canBeSetForPerson(role, feature)) {
                    continue;
                }
                String label = feature.parent()
                        .map(p -> p.labelFor(role) + " · " + feature.labelFor(role))
                        .orElse(feature.labelFor(role));
                AccessLevel fromRole = rolePolicy.levelFor(role, school, feature);
                pages.add(new PersonalPage(feature.name(), label, feature.parent().isPresent(), fromRole.label(),
                        Optional.ofNullable(mine.get(feature)).map(Enum::name).orElse(FOLLOW_ROLE)));
            }
            if (!pages.isEmpty()) {
                sections.add(new PersonalSection(group.label(), List.copyOf(pages)));
            }
        }
        return List.copyOf(sections);
    }

    /**
     * Replaces this person's exceptions with those submitted. "Follow their
     * role" stores nothing; a page they cannot be given is ignored.
     *
     * @return how many pages changed
     */
    @Transactional
    public int save(Authentication authentication, User admin, UUID userId, Map<String, String> submitted) {
        User user = editable(admin.getTenantId(), userId);
        if (user.getId().equals(admin.getId())) {
            throw new IllegalArgumentException("You can't set exceptions for yourself.");
        }
        StaffRole role = AccessPolicyService.staffRoleOf(user).orElseThrow();
        AccessPolicy before = policies.policyFor(user);
        AccessPolicy rolePolicy = policies.rolePolicyFor(user);
        SchoolCapabilities school = policies.capabilitiesOf(admin.getTenantId());

        Map<Feature, AccessLevel> wanted = new EnumMap<>(Feature.class);
        submitted.forEach((key, value) -> Feature.fromKey(key).ifPresent(feature ->
                AccessLevel.fromName(value).ifPresent(level -> wanted.put(feature, level))));
        AccessPolicy after = rolePolicy.withPersonal(role, wanted);

        rows.deleteByUserIdAndTenantId(user.getId(), admin.getTenantId());
        rows.flush();
        Instant now = clock.instant();
        for (Feature feature : Feature.values()) {
            after.personalChoice(feature).ifPresent(level -> rows.save(new UserFeatureAccess(
                    admin.getTenantId(), user.getId(), feature.name(), level.name(), now, admin.getId())));
        }

        List<String> changes = new ArrayList<>();
        for (Feature feature : Feature.values()) {
            if (feature.path().isEmpty() || !rolePolicy.canBeSetForPerson(role, feature)) {
                continue;
            }
            AccessLevel was = before.levelFor(role, school, feature);
            AccessLevel now2 = after.levelFor(role, school, feature);
            if (was != now2) {
                changes.add(feature.labelFor(role) + ": " + was.label() + " → " + now2.label());
            }
        }
        if (!changes.isEmpty()) {
            audit.log(authentication, "PERMISSIONS_UPDATED", "User", user.getId(),
                    user.getFullName() + " — " + String.join("; ", changes));
        }
        return changes.size();
    }

    /** Clears someone's exceptions: used when their role changes, so none carry over unseen. */
    @Transactional
    public boolean clearFor(UUID tenantId, UUID userId) {
        boolean had = !rows.findByUserIdAndTenantId(userId, tenantId).isEmpty();
        if (had) {
            rows.deleteByUserIdAndTenantId(userId, tenantId);
            rows.flush();
        }
        return had;
    }

    private List<User> staff(UUID tenantId) {
        return users.findByTenantIdAndRoleIn(tenantId, List.of(UserRole.ADMIN, UserRole.PRINCIPAL, UserRole.TEACHER));
    }

    /** The person, if they can have exceptions: anyone on staff except a full admin. */
    private User editable(UUID tenantId, UUID userId) {
        return staff(tenantId).stream()
                .filter(u -> u.getId().equals(userId) && roleLabel(u).isPresent())
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Exceptions are for principals, teachers and people in a custom role."));
    }

    /** What the person's role is called, or empty for a full admin. */
    private Optional<String> roleLabel(User u) {
        Optional<CustomRole> custom = policies.customRoleOf(u);
        if (custom.isPresent()) {
            return Optional.of(custom.get().name());
        }
        if (u.getRole() == UserRole.PRINCIPAL) {
            return Optional.of("Principal");
        }
        if (u.getRole() == UserRole.TEACHER) {
            return Optional.of("Teacher");
        }
        return Optional.empty();
    }
}
