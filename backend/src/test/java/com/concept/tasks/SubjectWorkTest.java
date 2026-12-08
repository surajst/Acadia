package com.concept.tasks;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.concept.tasks.app.SubjectWork;
import com.concept.tasks.app.SubjectWork.State;
import com.concept.tasks.app.SubjectWork.Summary;

/** The by-subject rules on their own: no Spring, no database. */
class SubjectWorkTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 9);
    private static final SubjectWork.Teacher PRIYA = new SubjectWork.Teacher(UUID.randomUUID(), "Priya Nair");
    private static final List<SubjectWork.Subject> CLASS = List.of(
            new SubjectWork.Subject("MATH", "Mathematics", "#4F46E5", List.of(PRIYA)),
            new SubjectWork.Subject("SCIENCE", "Science", null, List.of()),
            new SubjectWork.Subject("ENGLISH", "English", null, List.of()));

    private static SubjectWork.Work work(String subject, String title, LocalDate due, String submission, LocalDate handedIn) {
        return new SubjectWork.Work(UUID.randomUUID(), title, null, subject, "HOMEWORK", 30, due, submission, handedIn, null);
    }

    private static Summary find(List<Summary> all, String code) {
        return all.stream().filter(s -> s.code().equals(code)).findFirst().orElseThrow();
    }

    @Test
    void everySubjectTheClassStudiesAppearsEvenWithNothingSet() {
        List<Summary> out = SubjectWork.arrange(CLASS, List.of(), List.of(), TODAY);
        assertEquals(List.of("MATH", "SCIENCE", "ENGLISH"), out.stream().map(Summary::code).toList(),
                "the school's order when nothing is urgent");
        assertEquals(0, find(out, "SCIENCE").toDo());
        assertNull(find(out, "SCIENCE").completionRate(), "no deadline has passed, so no rate");
    }

    @Test
    void workMatchesItsSubjectByCodeOrNameAndTheMostUrgentComesFirst() {
        List<Summary> out = SubjectWork.arrange(CLASS, List.of(
                work("ENGLISH", "Essay", TODAY.plusDays(3), "NOT_SUBMITTED", null),
                work("Mathematics", "Fractions", TODAY.minusDays(1), "NOT_SUBMITTED", null)), List.of(), TODAY);
        assertEquals("MATH", out.get(0).code(), "an overdue subject leads");
        assertEquals(1, find(out, "MATH").overdue(), "'Mathematics' is MATH");
        assertEquals("ENGLISH", out.get(1).code());
        assertEquals(TODAY.plusDays(3), find(out, "ENGLISH").nextDue());
    }

    @Test
    void whereEachPieceStands() {
        Summary math = find(SubjectWork.arrange(CLASS, List.of(
                work("MATH", "Overdue", TODAY.minusDays(2), "NOT_SUBMITTED", null),
                work("MATH", "Today", TODAY, "NOT_SUBMITTED", null),
                work("MATH", "Later", TODAY.plusDays(4), "NOT_SUBMITTED", null),
                work("MATH", "Redo", TODAY.plusDays(2), "REJECTED", TODAY.minusDays(1)),
                work("MATH", "Waiting", TODAY.plusDays(1), "PENDING", TODAY),
                work("MATH", "Checked", TODAY.minusDays(5), "APPROVED", TODAY.minusDays(6))), List.of(), TODAY), "MATH");
        assertEquals(4, math.toDo());
        assertEquals(1, math.overdue());
        assertEquals(1, math.dueToday());
        assertEquals(1, math.handedIn());
        assertEquals(1, math.checked());
        assertEquals(30, math.pointsEarned(), "only checked work earns its points");
        assertEquals(List.of(State.OVERDUE, State.DUE_TODAY, State.SENT_BACK, State.COMING_UP, State.HANDED_IN, State.CHECKED),
                math.work().stream().map(SubjectWork.Item::state).toList());
    }

    @Test
    void completionIsOnTimeOutOfWorkWhoseDeadlineHasPassed() {
        Summary math = find(SubjectWork.arrange(CLASS, List.of(
                work("MATH", "On time", TODAY.minusDays(3), "APPROVED", TODAY.minusDays(3)),
                work("MATH", "Late", TODAY.minusDays(3), "APPROVED", TODAY.minusDays(1)),
                work("MATH", "Never", TODAY.minusDays(2), "NOT_SUBMITTED", null),
                work("MATH", "Sent back", TODAY.minusDays(2), "REJECTED", TODAY.minusDays(4)),
                work("MATH", "Not due yet", TODAY.plusDays(2), "NOT_SUBMITTED", null)), List.of(), TODAY), "MATH");
        assertEquals(25, math.completionRate(), "1 on time out of 4 past their deadline");
        assertTrue(math.work().stream().anyMatch(i -> i.title().equals("Late") && i.late()));
    }

    @Test
    void aShortCodeMatchesTheFullNameOfTheSameSubject() {
        List<SubjectWork.Subject> named = List.of(
                new SubjectWork.Subject("MATHEMATICS", "Mathematics", null, List.of(PRIYA)),
                new SubjectWork.Subject("ART", "Art", null, List.of()));
        List<Summary> out = SubjectWork.arrange(named, List.of(
                work("MATH", "Fractions", TODAY.plusDays(1), "NOT_SUBMITTED", null),
                work("ARTIFICIAL_INTELLIGENCE", "Chatbots", TODAY.plusDays(1), "NOT_SUBMITTED", null)),
                List.of(new SubjectWork.Marks("MATH", 70, List.of())), TODAY);
        assertEquals(1, find(out, "MATHEMATICS").toDo(), "MATH is Mathematics, not a second subject");
        assertEquals(70.0, find(out, "MATHEMATICS").marksAverage());
        assertEquals(0, find(out, "ART").toDo(), "a longer, different subject isn't swallowed by a short name");
        assertEquals(3, out.size());
    }

    @Test
    void workOutsideTheClassListStillShows() {
        List<Summary> out = SubjectWork.arrange(CLASS, List.of(
                work("COMPUTER_SCIENCE", "Scratch game", TODAY.plusDays(1), "NOT_SUBMITTED", null),
                work(null, "Form to sign", TODAY.plusDays(1), "NOT_SUBMITTED", null)), List.of(), TODAY);
        assertEquals("Computer Science", find(out, "COMPUTER_SCIENCE").name());
        assertEquals("Other", find(out, SubjectWork.OTHER).name());
    }

    @Test
    void marksAndFeedbackComeThrough() {
        SubjectWork.Work checked = new SubjectWork.Work(UUID.randomUUID(), "Fractions", null, "MATH", "PRACTICE", 20,
                TODAY.minusDays(1), "APPROVED", TODAY.minusDays(1), "  Neat working!  ");
        Summary math = find(SubjectWork.arrange(CLASS, List.of(checked),
                List.of(new SubjectWork.Marks("Mathematics", 82.46, List.of(78.0, 86.0))), TODAY), "MATH");
        assertEquals(82.5, math.marksAverage());
        assertEquals(List.of(78.0, 86.0), math.marksTrend());
        assertEquals("Neat working!", math.work().get(0).feedback());
        assertEquals("PRACTICE", math.work().get(0).type());
        assertEquals(List.of(PRIYA), math.teachers());
    }
}
