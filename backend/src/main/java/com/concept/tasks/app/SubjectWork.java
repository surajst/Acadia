package com.concept.tasks.app;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import com.concept.assignment.app.TeachingScope;

/**
 * A student's work, arranged by subject: the rules, with no storage or
 * framework in them, so they can be tested on their own and kept the same
 * however the data is fetched.
 *
 * <p>Every subject the class studies gets a summary, even with nothing set --
 * "Science: nothing to do" is worth knowing. Work in a subject the class
 * doesn't list (a timetable gap) still shows, under that subject; work with no
 * subject at all goes under "Other". Nothing is dropped.
 *
 * <p>Where a piece stands: checked (approved), handed in (waiting for the
 * teacher), sent back (to redo), or still to do -- overdue, due today, or
 * coming up.
 *
 * <p>Completion is <em>on time</em>: of the work whose deadline has passed, the
 * share handed in by its due date and not sent back. Late work counts as handed
 * in, just not on time. With no deadline passed yet there is no rate.
 */
public final class SubjectWork {

    private SubjectWork() {}

    public enum State { OVERDUE, DUE_TODAY, SENT_BACK, COMING_UP, HANDED_IN, CHECKED }

    public record Teacher(UUID userId, String name) {}

    /** A subject the class studies. */
    public record Subject(String code, String name, String colorHex, List<Teacher> teachers) {}

    /**
     * One piece of work and where the student is with it.
     *
     * @param submission NOT_SUBMITTED, PENDING, APPROVED or REJECTED
     * @param handedInOn the day it was (last) handed in, or null
     * @param feedback   the teacher's comment on checking it, or the reason it was sent back
     */
    public record Work(UUID id, String title, String description, String subjectCode, String type, int xp,
                       LocalDate dueDate, String submission, LocalDate handedInOn, String feedback) {}

    /** The student's marks in a subject: average percentage and recent results, oldest first. */
    public record Marks(String subjectCode, double averagePercentage, List<Double> trend) {}

    public record Item(UUID id, String title, String description, String type, int xp, LocalDate dueDate,
                       State state, LocalDate handedInOn, boolean late, String feedback) {}

    public record Summary(String code, String name, String colorHex, List<Teacher> teachers,
                          int toDo, int overdue, int dueToday, int handedIn, int checked,
                          LocalDate nextDue, Integer completionRate, int pointsEarned,
                          Double marksAverage, List<Double> marksTrend, List<Item> work) {}

    public static final String OTHER = "OTHER";

    /** The subjects, most urgent first; within the same urgency, in the school's order. */
    public static List<Summary> arrange(List<Subject> classSubjects, List<Work> work, List<Marks> marks, LocalDate today) {
        Map<String, Subject> subjects = new LinkedHashMap<>();
        for (Subject s : classSubjects) subjects.putIfAbsent(s.code(), s);

        Map<String, List<Work>> bySubject = new LinkedHashMap<>();
        for (Work w : work) {
            String code = subjectFor(w.subjectCode(), subjects);
            if (!subjects.containsKey(code)) {
                subjects.put(code, new Subject(code, OTHER.equals(code) ? "Other" : prettify(code), null, List.of()));
            }
            bySubject.computeIfAbsent(code, k -> new ArrayList<>()).add(w);
        }

        List<String> order = new ArrayList<>(subjects.keySet());
        List<Summary> out = new ArrayList<>();
        for (String code : order) {
            Subject s = subjects.get(code);
            Marks m = marks.stream().filter(x -> same(x.subjectCode(), s.code()) || same(x.subjectCode(), s.name()))
                    .findFirst().orElse(null);
            out.add(summarise(s, bySubject.getOrDefault(code, List.of()), m, today));
        }
        out.sort(Comparator.comparingInt((Summary x) -> -x.overdue())
                .thenComparingInt(x -> -x.dueToday())
                .thenComparingInt(x -> -x.toDo())
                .thenComparingInt(x -> order.indexOf(x.code())));
        return out;
    }

    static Summary summarise(Subject s, List<Work> work, Marks marks, LocalDate today) {
        List<Item> items = new ArrayList<>();
        int toDo = 0, overdue = 0, dueToday = 0, handedIn = 0, checked = 0, points = 0, dueSoFar = 0, onTime = 0;
        LocalDate nextDue = null;
        for (Work w : work) {
            State st = state(w, today);
            boolean late = w.handedInOn() != null && w.dueDate() != null && w.handedInOn().isAfter(w.dueDate());
            items.add(new Item(w.id(), w.title(), w.description(), w.type(), w.xp(), w.dueDate(), st, w.handedInOn(), late, blankToNull(w.feedback())));
            switch (st) {
                case OVERDUE -> { toDo++; overdue++; }
                case DUE_TODAY -> { toDo++; dueToday++; }
                case SENT_BACK, COMING_UP -> toDo++;
                case HANDED_IN -> handedIn++;
                case CHECKED -> { checked++; points += w.xp(); }
            }
            boolean open = st == State.OVERDUE || st == State.DUE_TODAY || st == State.SENT_BACK || st == State.COMING_UP;
            if (open && w.dueDate() != null && !w.dueDate().isBefore(today) && (nextDue == null || w.dueDate().isBefore(nextDue))) {
                nextDue = w.dueDate();
            }
            if (w.dueDate() != null && w.dueDate().isBefore(today)) {
                dueSoFar++;
                boolean accepted = !"REJECTED".equals(w.submission()) && !"NOT_SUBMITTED".equals(w.submission()) && w.submission() != null;
                if (accepted && w.handedInOn() != null && !w.handedInOn().isAfter(w.dueDate())) onTime++;
            }
        }
        items.sort(Comparator.comparingInt((Item i) -> i.state().ordinal())
                .thenComparing(i -> i.dueDate() == null ? LocalDate.MAX : i.dueDate()));
        Integer rate = dueSoFar == 0 ? null : Math.round(100f * onTime / dueSoFar);
        return new Summary(s.code(), s.name(), s.colorHex(), s.teachers(), toDo, overdue, dueToday, handedIn, checked,
                nextDue, rate, points,
                marks == null ? null : Math.round(marks.averagePercentage() * 10) / 10.0,
                marks == null ? List.of() : marks.trend(), List.copyOf(items));
    }

    static State state(Work w, LocalDate today) {
        String sub = w.submission() == null ? "NOT_SUBMITTED" : w.submission();
        if ("APPROVED".equals(sub)) return State.CHECKED;
        if ("PENDING".equals(sub)) return State.HANDED_IN;
        LocalDate due = w.dueDate();
        if (due != null && due.isBefore(today)) return State.OVERDUE;
        if (due != null && due.equals(today)) return State.DUE_TODAY;
        return "REJECTED".equals(sub) ? State.SENT_BACK : State.COMING_UP;
    }

    /** The class subject a piece of work belongs to: by code or name, else its own code, else Other. */
    static String subjectFor(String code, Map<String, Subject> subjects) {
        if (code == null || code.isBlank()) return OTHER;
        for (Subject s : subjects.values()) {
            if (same(s.code(), code) || same(s.name(), code)) return s.code();
        }
        return code.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_");
    }

    /**
     * One subject written two ways. Exactly the same once spaces and case are
     * set aside ({@link TeachingScope#sameSubject}), or a short code that begins
     * the full name -- MATH and Mathematics, ENG and English -- since a school
     * without a subject catalogue has nothing else to join the task's code to
     * the timetable's name. Three letters at least, and single words only, so
     * "IT" or "Art" never swallow a different subject.
     */
    static boolean same(String a, String b) {
        if (TeachingScope.sameSubject(a, b)) return true;
        if (a == null || b == null) return false;
        String x = shape(a), y = shape(b);
        String shorter = x.length() <= y.length() ? x : y, longer = shorter == x ? y : x;
        // Single words both: ART must not become Artificial Intelligence.
        return shorter.length() >= 3 && !shorter.contains("_") && !longer.contains("_") && longer.startsWith(shorter);
    }

    private static String shape(String v) {
        return v.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
    }

    /** SOCIAL_SCIENCE → "Social Science". */
    static String prettify(String code) {
        StringBuilder b = new StringBuilder();
        for (String w : code.toLowerCase(Locale.ROOT).split("_+")) {
            if (w.isEmpty()) continue;
            if (b.length() > 0) b.append(' ');
            b.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
        }
        return b.toString();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
