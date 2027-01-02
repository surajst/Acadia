package com.concept.access.domain;

import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class AccessPolicyTest {

    private static final SchoolCapabilities FULL = SchoolCapabilities.FULL;

    private static AccessPolicy limit(StaffRole role, Feature feature, AccessLevel level) {
        return AccessPolicy.of(Map.of(role, Map.of(feature, level)));
    }

    @Test
    void withNoChoicesEveryRoleHasWhatItAlwaysHad() {
        for (StaffRole role : StaffRole.values()) {
            for (Feature f : Feature.values()) {
                if (f.path().isPresent() && f.visibleTo(role, FULL)) {
                    assertThat(AccessPolicy.DEFAULT.levelFor(role, FULL, f)).as(role + " " + f).isEqualTo(AccessLevel.FULL);
                }
            }
        }
    }

    @Test
    void viewOnlyOpensPagesButRefusesChanges() {
        AccessPolicy p = limit(StaffRole.PRINCIPAL, Feature.FEE_LEDGER, AccessLevel.VIEW);
        assertThat(p.permits(StaffRole.PRINCIPAL, FULL, "/web/admin/fees", "GET")).isTrue();
        assertThat(p.permits(StaffRole.PRINCIPAL, FULL, "/web/admin/fees/invoice/abc/cancel", "POST")).isFalse();
        // Collections is its own item: untouched.
        assertThat(p.permits(StaffRole.PRINCIPAL, FULL, "/web/admin/fees/collections", "GET")).isTrue();
    }

    @Test
    void offHidesTheItemAndRefusesItsPagesAndApi() {
        AccessPolicy p = limit(StaffRole.TEACHER, Feature.DAILY_ATTENDANCE, AccessLevel.NONE);
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/attendance", "GET")).isFalse();
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/api/teacher/attendance/summary", "GET")).isFalse();
        Menu menu = Menu.build(StaffRole.TEACHER, FULL, "", HomeScreen.roleDefault(StaffRole.TEACHER), p);
        assertThat(menu.sections().stream().flatMap(s -> s.items().stream()).map(Menu.Item::key))
                .doesNotContain("DAILY_ATTENDANCE");
    }

    @Test
    void aPathNoItemCoversIsLeftToTheSecurityRules() {
        AccessPolicy p = limit(StaffRole.TEACHER, Feature.MESSAGES, AccessLevel.NONE);
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/web/teacher/student/123", "GET")).isTrue();
        assertThat(p.permits(StaffRole.TEACHER, FULL, "/api/notifications", "POST")).isTrue();
    }

    @Test
    void itemsARoleNeverHadAreNotItsBusiness() {
        // A teacher has no fee ledger; whether they may open it is for the security rules, as before.
        assertThat(AccessPolicy.DEFAULT.permits(StaffRole.TEACHER, FULL, "/web/admin/fees", "POST")).isTrue();
    }

    @Test
    void adminsAndAlwaysOnItemsCannotBeLimitedEvenByAStoredRow() {
        AccessPolicy p = AccessPolicy.of(Map.of(
                StaffRole.ADMIN, Map.of(Feature.FEE_LEDGER, AccessLevel.NONE),
                StaffRole.TEACHER, Map.of(Feature.MY_PREFERENCES, AccessLevel.NONE)));
        assertThat(p.levelFor(StaffRole.ADMIN, FULL, Feature.FEE_LEDGER)).isEqualTo(AccessLevel.FULL);
        assertThat(p.levelFor(StaffRole.TEACHER, FULL, Feature.MY_PREFERENCES)).isEqualTo(AccessLevel.FULL);
        assertThat(AccessPolicy.isEditable(StaffRole.ADMIN, Feature.FEE_LEDGER)).isFalse();
        assertThat(AccessPolicy.isEditable(StaffRole.TEACHER, Feature.FEE_LEDGER)).as("never had it").isFalse();
    }

    @Test
    void aGroupIsAsOpenAsItsMostOpenPage() {
        AccessPolicy p = AccessPolicy.of(Map.of(StaffRole.PRINCIPAL, Map.of(
                Feature.FEE_LEDGER, AccessLevel.NONE,
                Feature.FEE_COLLECTIONS, AccessLevel.NONE,
                Feature.FEE_DEFAULTERS, AccessLevel.VIEW)));
        assertThat(p.levelFor(StaffRole.PRINCIPAL, FULL, Feature.FEES)).isEqualTo(AccessLevel.VIEW);
        Menu menu = Menu.build(StaffRole.PRINCIPAL, FULL, "", Feature.DASHBOARD, p);
        Menu.Item fees = menu.sections().stream().flatMap(s -> s.items().stream())
                .filter(i -> i.key().equals("FEES")).findFirst().orElseThrow();
        assertThat(fees.children()).extracting(Menu.Item::key).containsExactly("FEE_DEFAULTERS");
    }

    @Test
    void aGroupWithEveryPageOffLeavesTheMenu() {
        AccessPolicy p = AccessPolicy.of(Map.of(StaffRole.PRINCIPAL, Map.of(
                Feature.FEE_LEDGER, AccessLevel.NONE,
                Feature.FEE_COLLECTIONS, AccessLevel.NONE,
                Feature.FEE_DEFAULTERS, AccessLevel.NONE)));
        Menu menu = Menu.build(StaffRole.PRINCIPAL, FULL, "", Feature.DASHBOARD, p);
        assertThat(menu.sections().stream().map(Menu.Section::group)).doesNotContain(MenuGroup.FINANCE);
    }

    @Test
    void homeFallsBackWhenTheUsualStartPageIsTurnedOff() {
        AccessPolicy p = limit(StaffRole.TEACHER, Feature.WORK_REVIEW, AccessLevel.NONE);
        Feature home = HomeScreen.resolve(StaffRole.TEACHER, FULL, Optional.empty(), p);
        assertThat(home).isNotEqualTo(Feature.WORK_REVIEW);
        assertThat(p.canSee(StaffRole.TEACHER, FULL, home)).isTrue();
    }

    @Test
    void aChosenHomeThatWasTurnedOffFallsBack() {
        AccessPolicy p = limit(StaffRole.TEACHER, Feature.MY_TASKS, AccessLevel.NONE);
        assertThat(HomeScreen.resolve(StaffRole.TEACHER, FULL, Optional.of(Feature.MY_TASKS), p))
                .isEqualTo(Feature.WORK_REVIEW);
    }

    @Test
    void theLongestPrefixPicksTheItem() {
        AccessPolicy p = limit(StaffRole.PRINCIPAL, Feature.FEE_COLLECTIONS, AccessLevel.NONE);
        assertThat(p.permits(StaffRole.PRINCIPAL, FULL, "/web/admin/fees/collections", "GET")).isFalse();
        assertThat(p.permits(StaffRole.PRINCIPAL, FULL, "/web/admin/fees", "GET")).isTrue();
    }

    @Test
    void noTwoItemsGuardTheSameAddress() {
        // Two items claiming one prefix would make the winner depend on declaration order.
        var prefixes = Stream.of(Feature.values()).flatMap(f -> f.guardedPrefixes().stream()).toList();
        assertThat(prefixes).doesNotHaveDuplicates();
    }
}
