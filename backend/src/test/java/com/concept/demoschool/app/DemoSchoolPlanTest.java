package com.concept.demoschool.app;

import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The demo school's plan: fictional, consistent, and the same every build. */
class DemoSchoolPlanTest {

    @Test
    void everyLoginIsOnADomainThatCanNeverReceiveMail() {
        DemoSchoolPlan.STAFF.forEach(s -> assertTrue(DemoSchoolPlan.email(s.login()).endsWith("@sunrise.example")));
        assertEquals("arjun@sunrise.example", DemoSchoolPlan.email(DemoSchoolPlan.STUDENT_LOGIN));
    }

    @Test
    void everySubjectHasATeacherAndNoTeacherIsInTwoRoomsAtOnce() {
        for (String subject : DemoSchoolPlan.SUBJECTS) {
            assertEquals(1, DemoSchoolPlan.STAFF.stream().filter(s -> subject.equals(s.subject())).count(), subject);
        }
        for (int d = 0; d < DemoSchoolPlan.DAY_CODES.length; d++) {
            for (int p = 0; p < DemoSchoolPlan.PERIODS.length; p++) {
                Set<String> taught = new HashSet<>();
                for (int s = 0; s < DemoSchoolPlan.SECTIONS.size(); s++) {
                    assertTrue(taught.add(DemoSchoolPlan.subjectFor(s, d, p)), "clash on day " + d + " period " + p);
                }
            }
        }
    }

    @Test
    void pupilsAreUniqueAndRollNumbersReadLikeASchools() {
        Set<String> names = new HashSet<>();
        for (int s = 0; s < DemoSchoolPlan.SECTIONS.size(); s++) {
            DemoSchoolPlan.pupilsOf(s).forEach(p -> assertTrue(names.add(p.firstName() + " " + p.lastName())));
        }
        assertEquals(40, names.size());
        assertEquals("6A-01", DemoSchoolPlan.rollNumber(DemoSchoolPlan.SECTIONS.get(0), 0));
        assertEquals("8A-10", DemoSchoolPlan.rollNumber(DemoSchoolPlan.SECTIONS.get(3), 9));
        assertEquals("Arjun", DemoSchoolPlan.pupilsOf(0).get(0).firstName());
    }

    @Test
    void marksAndAttendanceAreBelievableAndRepeatable() {
        int sum = 0;
        for (int s = 0; s < 4; s++) {
            for (int i = 0; i < 10; i++) {
                int m = DemoSchoolPlan.markFor(DemoSchoolPlan.rollNumber(DemoSchoolPlan.SECTIONS.get(s), i), "MATHEMATICS");
                assertTrue(m >= 35 && m <= 98, "mark " + m);
                sum += m;
            }
        }
        int average = sum / 40;
        assertTrue(average > 60 && average < 85, "class average " + average);
        assertEquals(DemoSchoolPlan.markFor("6A-01", "SCIENCE"), DemoSchoolPlan.markFor("6A-01", "SCIENCE"));
        long present = 0;
        for (int d = 0; d < 100; d++) {
            if (DemoSchoolPlan.attendanceFor("6A-01", "day" + d).equals("PRESENT")) present++;
        }
        assertTrue(present > 75, "mostly present: " + present);
    }

    @Test
    void checkedWorkIsWorkThatWasSetAndTheRegisterSkipsWeekendsAndToday() {
        List<String> titles = DemoSchoolPlan.HOMEWORK.stream().map(DemoSchoolPlan.Homework::title).toList();
        DemoSchoolPlan.CHECKED.forEach(c -> assertTrue(titles.contains(c.title()), c.title()));

        LocalDate monday = LocalDate.of(2026, 12, 21);
        List<LocalDate> days = DemoSchoolService.schoolDaysBefore(monday, 5);
        assertEquals(LocalDate.of(2026, 12, 18), days.get(0), "Friday, not today or the weekend");
        assertFalse(days.contains(monday));
        days.forEach(d -> assertTrue(d.getDayOfWeek().getValue() <= DayOfWeek.FRIDAY.getValue()));
    }
}
