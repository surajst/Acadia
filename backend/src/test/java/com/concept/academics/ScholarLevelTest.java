package com.concept.academics;

import com.concept.academics.app.ScholarLevel;
import com.concept.academics.data.StudentMetric;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ScholarLevelTest {

    @Test
    void everyFiveHundredEarnedIsALevel() {
        assertEquals(1, ScholarLevel.of(0).level());
        assertEquals(1, ScholarLevel.of(499).level());
        assertEquals(2, ScholarLevel.of(500).level());
        assertEquals(3, ScholarLevel.of(1250).level());
    }

    @Test
    void progressAndDistanceToTheNextLevel() {
        ScholarLevel l = ScholarLevel.of(1250);
        assertEquals(50, l.progressPercent());
        assertEquals(250, l.xpToNext());
        assertEquals(1, ScholarLevel.of(-10).level(), "a bad total never goes below level 1");
    }

    @Test
    void earningRaisesBothTheBalanceAndTheTotalEarned() {
        StudentMetric m = new StudentMetric();
        m.setSchoolXp(40);
        m.setSchoolXpEarned(100);

        m.earnSchoolXp(25);

        assertEquals(65, m.getSchoolXp());
        assertEquals(125, m.getSchoolXpEarned());
    }

    @Test
    void aZeroOrNegativeAwardChangesNothing() {
        StudentMetric m = new StudentMetric();
        m.setSchoolXp(40);
        m.setSchoolXpEarned(100);

        m.earnSchoolXp(0);
        m.earnSchoolXp(-5);

        assertEquals(40, m.getSchoolXp());
        assertEquals(100, m.getSchoolXpEarned());
    }
}
