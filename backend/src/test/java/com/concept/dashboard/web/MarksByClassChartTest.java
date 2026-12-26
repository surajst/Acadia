package com.concept.dashboard.web;

import com.concept.academics.app.ClassMarks;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class MarksByClassChartTest {

    @Test
    void nothingToDrawWithoutMarks() {
        assertThat(MarksByClassChart.of(List.of())).isNull();
        assertThat(MarksByClassChart.of(null)).isNull();
    }

    @Test
    void oneBarPerTermWithMarksScaledFromTheBaseline() {
        Map<String, Integer> six = new LinkedHashMap<>();
        six.put("TERM1", 50); six.put("TERM2", 100);
        Map<String, Integer> seven = new LinkedHashMap<>();
        seven.put("TERM1", 75);
        MarksByClassChart c = MarksByClassChart.of(List.of(new ClassMarks("Grade 6", six, 30), new ClassMarks("Grade 7", seven, 28)));

        assertThat(c.legend()).extracting(MarksByClassChart.Legend::term).containsExactly("Term 1", "Term 2");
        assertThat(c.groups()).hasSize(2);
        List<MarksByClassChart.Bar> bars = c.groups().get(0).bars();
        assertThat(bars).hasSize(2);
        assertThat(bars.get(1).y()).isEqualTo(22);                     // 100% reaches the top
        assertThat(bars.get(0).y() + bars.get(0).h()).isEqualTo(c.baseline());
        assertThat(bars.get(0).h() * 2).isBetween(bars.get(1).h() - 1, bars.get(1).h() + 1);
        assertThat(c.groups().get(1).bars()).hasSize(1);                // Grade 7 has no Term 2 bar
        assertThat(c.summary()).contains("Grade 6: Term 1 50%, Term 2 100%").contains("Grade 7: Term 1 75%");
    }
}
