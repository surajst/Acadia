package com.concept.nursery.domain;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PickupRulesTest {

    @Test
    void onlyTheOfficeReleasesAChildToSomeoneOffTheList() {
        assertThatThrownBy(() -> PickupRules.checkOffList(false, "Suresh", "Uncle", "Mother phoned"))
                .hasMessageContaining("Only the office");
        assertThatCode(() -> PickupRules.checkOffList(true, "Suresh", "Uncle", "Mother phoned")).doesNotThrowAnyException();
    }

    @Test
    void theOfficeMustSayWhoAndWhy() {
        assertThatThrownBy(() -> PickupRules.checkOffList(true, "Suresh", "Uncle", " "))
                .hasMessageContaining("why they're collecting");
        assertThatThrownBy(() -> PickupRules.checkOffList(true, "", "Uncle", "Mother phoned"))
                .hasMessageContaining("name");
        assertThatThrownBy(() -> PickupRules.checkOffList(true, "Suresh", "Uncle", "x".repeat(301)))
                .hasMessageContaining("short");
    }

    @Test
    void aMarkCanBeUndoneForTenMinutes() {
        Instant done = Instant.parse("2027-01-15T09:00:00Z");
        assertThat(PickupRules.canUndo(done, done.plusSeconds(60))).isTrue();
        assertThat(PickupRules.canUndo(done, done.plusSeconds(600))).isTrue();
        assertThat(PickupRules.canUndo(done, done.plusSeconds(601))).isFalse();
        assertThat(PickupRules.canUndo(null, done)).isFalse();
    }
}
