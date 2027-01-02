package com.concept.access.app;

import com.concept.access.data.UserHomeScreen;
import com.concept.access.data.UserHomeScreenRepository;
import com.concept.access.domain.Feature;
import com.concept.access.domain.HomeScreen;
import com.concept.access.domain.Menu;
import com.concept.access.domain.SchoolCapabilities;
import com.concept.access.domain.StaffRole;
import com.concept.tenant.SchoolType;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The staff portal's left menu and each person's home screen.
 *
 * <p>The rules live in {@code access.domain}; this class only finds the facts
 * they need (who, which school, what they chose) and stores a new choice.
 */
@Service
public class NavigationService {

    /** One page someone may choose to start on, as the preferences form lists it. */
    public record HomeOption(String key, String label, String section, boolean selected) {
    }

    private final UserHomeScreenRepository homeScreens;
    private final TenantRepository tenants;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public NavigationService(UserHomeScreenRepository homeScreens, TenantRepository tenants) {
        this(homeScreens, tenants, Clock.systemUTC());
    }

    NavigationService(UserHomeScreenRepository homeScreens, TenantRepository tenants, Clock clock) {
        this.homeScreens = homeScreens;
        this.tenants = tenants;
        this.clock = clock;
    }

    /** The menu for this person on this page, or empty for someone who is not staff. */
    @Transactional(readOnly = true)
    public Optional<Menu> menuFor(User user, String currentPath) {
        return staffRole(user).map(role -> {
            SchoolCapabilities school = capabilitiesOf(user);
            return Menu.build(role, school, currentPath, home(user, role, school));
        });
    }

    /** Where this person starts: their choice if still valid, else their role's usual page. Empty for non-staff. */
    @Transactional(readOnly = true)
    public Optional<String> homePathFor(User user) {
        return staffRole(user).flatMap(role -> home(user, role, capabilitiesOf(user)).path());
    }

    @Transactional(readOnly = true)
    public List<HomeOption> homeOptions(User user) {
        StaffRole role = staffRole(user).orElseThrow(NotStaffException::new);
        SchoolCapabilities school = capabilitiesOf(user);
        Feature current = home(user, role, school);
        return HomeScreen.options(role, school).stream()
                .map(f -> new HomeOption(f.name(), f.labelFor(role), f.group().label(), f == current))
                .toList();
    }

    /**
     * Saves where this person wants to start.
     *
     * @throws IllegalArgumentException for a page they cannot open or that cannot be a home screen;
     *                                  a hand-edited form must not store a page that refuses them at sign-in
     */
    @Transactional
    public void chooseHome(User user, String featureKey) {
        StaffRole role = staffRole(user).orElseThrow(NotStaffException::new);
        Feature feature = Feature.fromKey(featureKey)
                .filter(f -> HomeScreen.isAllowed(role, capabilitiesOf(user), f))
                .orElseThrow(() -> new IllegalArgumentException("That page can't be your home screen."));
        Instant now = clock.instant();
        UserHomeScreen row = homeScreens.findByUserIdAndTenantId(user.getId(), user.getTenantId())
                .orElseGet(() -> new UserHomeScreen(user.getId(), user.getTenantId(), feature.name(), now));
        row.choose(feature.name(), now);
        homeScreens.save(row);
    }

    private Feature home(User user, StaffRole role, SchoolCapabilities school) {
        Optional<Feature> chosen = user.getId() == null || user.getTenantId() == null
                ? Optional.empty()
                : homeScreens.findByUserIdAndTenantId(user.getId(), user.getTenantId())
                        .flatMap(row -> Feature.fromKey(row.getFeatureKey()));
        return HomeScreen.resolve(role, school, chosen);
    }

    private static Optional<StaffRole> staffRole(User user) {
        return user == null || user.getRole() == null
                ? Optional.empty()
                : StaffRole.from(user.getRole().name());
    }

    private SchoolCapabilities capabilitiesOf(User user) {
        UUID tenantId = user.getTenantId();
        SchoolType type = tenantId == null ? null : tenants.findById(tenantId)
                .map(Tenant::getSchoolType)
                .orElse(null);
        return type == null
                ? SchoolCapabilities.FULL
                : new SchoolCapabilities(type.hasSyllabus(), type.hasExamScores());
    }

    /** Thrown when someone outside the staff roles reaches a staff-only action. */
    public static class NotStaffException extends RuntimeException {
        public NotStaffException() {
            super("Only school staff have a home screen to choose.");
        }
    }
}
