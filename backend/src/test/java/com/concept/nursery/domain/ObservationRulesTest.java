package com.concept.nursery.domain;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.EnumMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ObservationRulesTest {

    private static final LocalDate TODAY = LocalDate.of(2027, 1, 15);

    @Test
    void anObservationSaysWhatHappenedAndWhen() {
        assertThat(ObservationRules.checkObservation("  Stacked cups  ", TODAY, TODAY)).isEqualTo("Stacked cups");
        assertThatThrownBy(() -> ObservationRules.checkObservation(" ", TODAY, TODAY)).hasMessageContaining("what the child did");
        assertThatThrownBy(() -> ObservationRules.checkObservation("x", TODAY.plusDays(1), TODAY)).hasMessageContaining("future");
        assertThatThrownBy(() -> ObservationRules.checkObservation("x".repeat(601), TODAY, TODAY)).hasMessageContaining("600");
    }

    @Test
    void aTermHasANameAndEndsAfterItStarts() {
        assertThat(ObservationRules.checkTerm("  Term   1 ", TODAY.minusDays(60), TODAY)).isEqualTo("Term 1");
        assertThatThrownBy(() -> ObservationRules.checkTerm("Term 1", TODAY, TODAY.minusDays(1))).hasMessageContaining("end after");
        assertThatThrownBy(() -> ObservationRules.checkTerm("", TODAY, TODAY)).hasMessageContaining("Name the report");
    }

    @Test
    void aReportIsPublishedOnlyWithEveryAreaDone() {
        Map<DevelopmentArea, Progress> levels = new EnumMap<>(DevelopmentArea.class);
        levels.put(DevelopmentArea.PHYSICAL, Progress.CONFIDENT);
        assertThatThrownBy(() -> ObservationRules.checkPublishable(levels))
                .hasMessageContaining("Positive learning habits").hasMessageNotContaining("Physical development");
        for (DevelopmentArea a : DevelopmentArea.values()) levels.put(a, Progress.DEVELOPING);
        assertThatCode(() -> ObservationRules.checkPublishable(levels)).doesNotThrowAnyException();
    }

    @Test
    void theAreasAreTheSixOfTheFoundationalStage() {
        assertThat(DevelopmentArea.values()).hasSize(6);
        assertThat(DevelopmentArea.LEARNING_HABITS.label()).isEqualTo("Positive learning habits");
    }
}
