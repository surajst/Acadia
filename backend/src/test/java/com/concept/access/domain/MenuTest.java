package com.concept.access.domain;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

class MenuTest {

    private static final SchoolCapabilities FULL = SchoolCapabilities.FULL;
    private static final SchoolCapabilities PRESCHOOL = new SchoolCapabilities(false, false);

    private static List<String> keys(Menu menu) {
        return menu.sections().stream()
                .flatMap(s -> s.items().stream())
                .flatMap(i -> Stream.concat(Stream.of(i), i.children().stream()))
                .map(Menu.Item::key)
                .toList();
    }

    private static Menu menu(StaffRole role, SchoolCapabilities school, String path) {
        return Menu.build(role, school, path, HomeScreen.roleDefault(role));
    }

    @Test
    void adminSeesEverythingTheOldSidebarShowedThem() {
        assertThat(keys(menu(StaffRole.ADMIN, FULL, "/web/admin/dashboard"))).contains(
                "DASHBOARD", "TIMETABLE", "CURRICULUM", "SUBJECTS", "PHOTOS", "FEES", "FEE_LEDGER",
                "WORK_REVIEW", "SCHOOL_MANAGEMENT", "ADMISSIONS", "TEACHER_ASSIGNMENTS",
                "IMPORT_EXPORT", "BUS_ROUTES", "AUDIT_LOG", "SETUP_WIZARD", "MY_PREFERENCES");
    }

    @Test
    void teacherSeesTheirClassroomAndNoOfficePages() {
        List<String> keys = keys(menu(StaffRole.TEACHER, FULL, "/web/teacher/dashboard"));
        assertThat(keys).contains("DAILY_ATTENDANCE", "WORK_REVIEW", "MY_TASKS", "VIDEOS", "PHOTOS",
                "GRADEBOOK", "MESSAGES", "MY_PREFERENCES");
        assertThat(keys).doesNotContain("DASHBOARD", "FEES", "ADMISSIONS", "TIMETABLE", "AUDIT_LOG");
    }

    @Test
    void principalSeesTheReadOnlyFeePagesButNotFeeSettings() {
        List<String> keys = keys(menu(StaffRole.PRINCIPAL, FULL, "/web/admin/dashboard"));
        assertThat(keys).contains("FEE_LEDGER", "FEE_COLLECTIONS", "FEE_DEFAULTERS", "AUDIT_LOG");
        assertThat(keys).doesNotContain("FEE_SETTINGS", "TIMETABLE", "SETUP_WIZARD", "ADMISSIONS");
    }

    @Test
    void aPreschoolHasNoSyllabusOrGradebookItems() {
        assertThat(keys(menu(StaffRole.ADMIN, PRESCHOOL, ""))).doesNotContain("CURRICULUM", "SUBJECTS");
        assertThat(keys(menu(StaffRole.TEACHER, PRESCHOOL, ""))).doesNotContain("GRADEBOOK");
    }

    @Test
    void onlyTheLongestMatchingPageIsActiveAndItsParentStartsOpen() {
        Menu menu = menu(StaffRole.ADMIN, FULL, "/web/admin/fees/collections");
        Menu.Item fees = menu.sections().stream().flatMap(s -> s.items().stream())
                .filter(i -> i.key().equals("FEES")).findFirst().orElseThrow();
        assertThat(fees.open()).isTrue();
        assertThat(fees.children()).filteredOn(Menu.Item::active).extracting(Menu.Item::key)
                .containsExactly("FEE_COLLECTIONS");
    }

    @Test
    void aSubPageStillShowsItsSection() {
        Menu menu = menu(StaffRole.ADMIN, FULL, "/web/admin/audit-log/data");
        assertThat(menu.sections().stream().flatMap(s -> s.items().stream()).filter(Menu.Item::active))
                .extracting(Menu.Item::key).containsExactly("AUDIT_LOG");
    }

    @Test
    void aSimilarPathIsNotMistakenForASubPage() {
        // /web/admin/feesX is not under /web/admin/fees.
        Menu menu = menu(StaffRole.ADMIN, FULL, "/web/admin/feesX");
        assertThat(menu.sections().stream().flatMap(s -> s.items().stream())
                .flatMap(i -> Stream.concat(Stream.of(i), i.children().stream()))
                .anyMatch(Menu.Item::active)).isFalse();
    }

    @Test
    void noSectionIsEverEmpty() {
        for (StaffRole role : StaffRole.values()) {
            for (Menu.Section section : menu(role, PRESCHOOL, "").sections()) {
                assertThat(section.items()).as(role + " " + section.group()).isNotEmpty();
            }
        }
    }

    @Test
    void theSameQueueIsNamedForWhoIsLooking() {
        assertThat(Feature.WORK_REVIEW.labelFor(StaffRole.TEACHER)).isEqualTo("Verification queue");
        assertThat(Feature.WORK_REVIEW.labelFor(StaffRole.ADMIN)).isEqualTo("Student work review");
    }

    @Test
    void theLogoGoesToTheChosenHome() {
        Menu menu = Menu.build(StaffRole.ADMIN, FULL, "", Feature.FEE_LEDGER);
        assertThat(menu.homePath()).isEqualTo("/web/admin/fees");
    }

    @Test
    void everyChildIsDeclaredAfterItsParentAndParentsHaveNoPage() {
        for (Feature feature : Feature.values()) {
            Optional<Feature> parent = feature.parent();
            parent.ifPresent(p -> {
                assertThat(p.ordinal()).isLessThan(feature.ordinal());
                assertThat(p.group()).isEqualTo(feature.group());
                assertThat(p.path()).as(p + " opens to show its sub-pages").isEmpty();
            });
        }
    }
}
