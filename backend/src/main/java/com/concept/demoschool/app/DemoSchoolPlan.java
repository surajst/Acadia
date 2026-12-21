package com.concept.demoschool.app;

import java.util.ArrayList;
import java.util.List;

/**
 * What the demo school contains: a fictional school, staff, classes, pupils,
 * homework, marks, fees and enquiries. Pure data and arithmetic, so the whole
 * school is the same every time it is built, and nothing here can reach a real
 * person: the names are invented and every login sits on {@code .example}, a
 * domain reserved so that mail to it can never be delivered.
 */
public final class DemoSchoolPlan {

    private DemoSchoolPlan() {}

    public static final String SCHOOL_NAME = "Sunrise Public School";
    public static final String SUBDOMAIN = "sunrise-demo";
    public static final String DOMAIN = "sunrise.example";

    public static String email(String local) {
        return local + "@" + DOMAIN;
    }

    public enum Role { ADMIN, PRINCIPAL, TEACHER }

    /** One member of staff; {@code subject} is the subject's code, {@code homeClass} the section they lead. */
    public record Staff(String fullName, String login, Role role, String subject, String homeClass) {}

    public static final List<Staff> STAFF = List.of(
            new Staff("Anil Kumar", "admin", Role.ADMIN, null, null),
            new Staff("Dr. Meera Rao", "principal", Role.PRINCIPAL, null, null),
            new Staff("Priya Nair", "teacher", Role.TEACHER, "MATHEMATICS", "Grade 6|A"),
            new Staff("Rahul Menon", "rahul", Role.TEACHER, "ENGLISH", "Grade 6|B"),
            new Staff("Kavita Joshi", "kavita", Role.TEACHER, "SCIENCE", "Grade 7|A"),
            new Staff("Suresh Pillai", "suresh", Role.TEACHER, "SOCIAL_SCIENCE", "Grade 8|A"),
            new Staff("Neha Kapoor", "neha", Role.TEACHER, "LANGUAGE", null));

    /** The language subject is shown as Hindi in this school. */
    public static final String LANGUAGE_NAME = "Hindi";

    /** Subject codes in the order a timetable cycles through them. */
    /** The subject the syllabus is built for: Maths, where TenUp chapter practice exists. */
    public static final String SYLLABUS_SUBJECT = "MATHEMATICS";
    /** XP for finishing a syllabus topic. */
    public static final int SYLLABUS_XP = 30;

    /** "Grade 6" is standard 6. */
    public static int standardOf(String grade) {
        return Integer.parseInt(grade.replaceAll("\\D+", ""));
    }

    public static final List<String> SUBJECTS = List.of("MATHEMATICS", "ENGLISH", "SCIENCE", "SOCIAL_SCIENCE", "LANGUAGE");

    public record Section(String grade, String name, String room) {
        public String key() { return grade + "|" + name; }
        public String label() { return grade + " " + name; }
        public int standard() { return Integer.parseInt(grade.replaceAll("\\D", "")); }
    }

    public static final List<Section> SECTIONS = List.of(
            new Section("Grade 6", "A", "Room 101"),
            new Section("Grade 6", "B", "Room 102"),
            new Section("Grade 7", "A", "Room 201"),
            new Section("Grade 8", "A", "Room 301"));

    public record Pupil(String firstName, String lastName, String guardianFirst, String guardianLast) {}

    private static final String[][] PUPILS = {
            // Grade 6 A -- Arjun first: he is the pupil the demo logs in as.
            {"Arjun", "Sharma", "Ramesh", "Sharma"}, {"Ananya", "Iyer", "Lakshmi", "Iyer"},
            {"Kabir", "Singh", "Harpreet", "Singh"}, {"Meera", "Pillai", "Gopal", "Pillai"},
            {"Ishaan", "Rao", "Sunita", "Rao"}, {"Tara", "Bose", "Dipankar", "Bose"},
            {"Zoya", "Khan", "Imran", "Khan"}, {"Aditya", "Verma", "Manoj", "Verma"},
            {"Diya", "Menon", "Anita", "Menon"}, {"Rohan", "Gupta", "Vikas", "Gupta"},
            // Grade 6 B
            {"Saanvi", "Reddy", "Kiran", "Reddy"}, {"Vihaan", "Joshi", "Prakash", "Joshi"},
            {"Aarohi", "Desai", "Nikhil", "Desai"}, {"Kian", "Fernandes", "Joseph", "Fernandes"},
            {"Myra", "Kulkarni", "Shreya", "Kulkarni"}, {"Arnav", "Patil", "Sachin", "Patil"},
            {"Riya", "Nair", "Deepa", "Nair"}, {"Yash", "Shetty", "Ravi", "Shetty"},
            {"Navya", "Bhat", "Ganesh", "Bhat"}, {"Dev", "Malhotra", "Ritu", "Malhotra"},
            // Grade 7 A
            {"Aisha", "Siddiqui", "Farah", "Siddiqui"}, {"Reyansh", "Agarwal", "Amit", "Agarwal"},
            {"Kavya", "Hegde", "Shobha", "Hegde"}, {"Aryan", "Thomas", "Mathew", "Thomas"},
            {"Ira", "Chatterjee", "Joyita", "Chatterjee"}, {"Vivaan", "Gowda", "Harish", "Gowda"},
            {"Anika", "Das", "Nisha", "Das"}, {"Shaurya", "Kapoor", "Rahul", "Kapoor"},
            {"Pari", "Iyengar", "Srinivas", "Iyengar"}, {"Atharv", "Naidu", "Ramana", "Naidu"},
            // Grade 8 A
            {"Sara", "D'Souza", "Maria", "D'Souza"}, {"Krish", "Mehta", "Jignesh", "Mehta"},
            {"Avni", "Kamath", "Rakshita", "Kamath"}, {"Om", "Yadav", "Sanjay", "Yadav"},
            {"Nitya", "Krishnan", "Anand", "Krishnan"}, {"Laksh", "Saxena", "Pooja", "Saxena"},
            {"Mahi", "Banerjee", "Sourav", "Banerjee"}, {"Rudra", "Pandey", "Garima", "Pandey"},
            {"Tanvi", "Shah", "Hetal", "Shah"}, {"Dhruv", "Arora", "Neeraj", "Arora"},
    };

    public static final int PUPILS_PER_SECTION = 10;

    /** The pupils of one section, in roll order. */
    public static List<Pupil> pupilsOf(int sectionIndex) {
        List<Pupil> out = new ArrayList<>();
        for (int i = 0; i < PUPILS_PER_SECTION; i++) {
            String[] p = PUPILS[sectionIndex * PUPILS_PER_SECTION + i];
            out.add(new Pupil(p[0], p[1], p[2], p[3]));
        }
        return out;
    }

    /** "6A-01": grade number, section letter, two-digit position. */
    public static String rollNumber(Section section, int position) {
        return section.standard() + section.name() + "-" + String.format("%02d", position + 1);
    }

    /** The demo pupil and parent who sign in to the app. */
    public static final String STUDENT_LOGIN = "arjun";
    public static final String PARENT_LOGIN = "parent";

    public static final String[] DAY_CODES = {"MON", "TUE", "WED", "THU", "FRI"};
    public static final String[][] PERIODS = {
            {"08:30", "09:15"}, {"09:20", "10:05"}, {"10:20", "11:05"},
            {"11:10", "11:55"}, {"12:40", "13:25"}};

    /** Subject for a period: each day starts one subject later, so every subject appears every day. */
    public static String subjectFor(int sectionIndex, int day, int period) {
        return SUBJECTS.get((period + day + sectionIndex) % SUBJECTS.size());
    }

    /** One piece of work a teacher sets. {@code dueInDays} may be negative: already due. */
    public record Homework(String subject, String type, String title, String description, int xp, int dueInDays) {}

    public static final List<Homework> HOMEWORK = List.of(
            new Homework("MATHEMATICS", "HOMEWORK", "Fractions worksheet, questions 1-12",
                    "Show your working for each one. We will go through the tricky ones on Thursday.", 20, 2),
            new Homework("MATHEMATICS", "PRACTICE", "Ten mental-maths sums a day",
                    "Time yourself each day this week and write the time next to the date.", 10, 5),
            new Homework("ENGLISH", "READING", "Read chapter 4 of the class novel",
                    "Note down two questions you would ask the narrator. We will use them in the discussion.", 15, 3),
            new Homework("SCIENCE", "PROJECT", "Build a simple circuit",
                    "A drawing is fine if you cannot get the parts. Label the switch, the cell and the bulb.", 40, 9),
            new Homework("SOCIAL_SCIENCE", "PRACTICE", "Label the rivers on the blank map",
                    "Use the atlas on page 42. Colour the tributaries a lighter shade than the main river.", 20, 4),
            new Homework("LANGUAGE", "HOMEWORK", "Write five sentences about your school",
                    "Use at least two new words from this week's lesson.", 15, 1),
            new Homework("ENGLISH", "HOMEWORK", "Letter to a friend about a holiday",
                    "About 120 words. Remember the address, date and a proper sign-off.", 20, -2));

    /** The Grade 6 A work Arjun has handed in, and what his teacher said about it. */
    public record Checked(String title, String feedback) {}

    public static final List<Checked> CHECKED = List.of(
            new Checked("Letter to a friend about a holiday",
                    "Lovely detail about the beach, Arjun. Watch your full stops in the second paragraph."),
            new Checked("Write five sentences about your school",
                    "Good use of new words. Try joining two sentences with 'kyunki' next time."));

    /** Unit tests, one per subject, for every section. */
    public record Test(String subject, String title, int daysAgo) {}

    public static final List<Test> TESTS = List.of(
            new Test("MATHEMATICS", "Unit Test 1: Fractions and Decimals", 24),
            new Test("ENGLISH", "Unit Test 1: Comprehension and Grammar", 20),
            new Test("SCIENCE", "Unit Test 1: Matter and Materials", 18),
            new Test("SOCIAL_SCIENCE", "Unit Test 1: Maps and Regions", 15),
            new Test("LANGUAGE", "Unit Test 1: Reading and Writing", 12));

    /**
     * A pupil's mark out of 100: steady per pupil, varying a little by subject,
     * so the class has a spread from the 50s to the 90s and each child a profile.
     */
    public static int markFor(String pupilKey, String subject) {
        int base = 55 + spread(36, pupilKey);
        int score = base + spread(13, pupilKey, subject) - 6;
        return Math.max(35, Math.min(98, score));
    }

    /** Attendance on one day: mostly present, with a few absences and late arrivals. */
    public static String attendanceFor(String pupilKey, String day) {
        int roll = spread(100, pupilKey, day);
        return roll < 90 ? "PRESENT" : roll < 96 ? "ABSENT" : "TARDY";
    }

    public static final int ATTENDANCE_DAYS = 20;

    /** Annual fee per grade, in rupees, paid in three terms. */
    public static int annualFee(int standard) {
        return 54_000 + (standard - 6) * 3_000;
    }

    public static final String[] TERMS = {"Term 1", "Term 2", "Term 3"};
    /** Days after the academic year starts (1 June) that each term falls due. */
    public static final int[] TERM_DUE_OFFSETS = {14, 135, 225};

    /** Whether a pupil has paid Term 2 too: most have; a few are the overdue list. */
    public static boolean paidTerm2(String pupilKey) {
        return spread(10, pupilKey, "fees") >= 3;
    }

    /** Enquiries on the admissions desk. */
    public record Enquiry(String source, String parent, String phone, String child, String classWanted,
                          String status, String note) {}

    public static final List<Enquiry> ENQUIRIES = List.of(
            new Enquiry("WALK_IN", "Lata Iyer", "98450 12345", "Diya", "Grade 1", "VISIT_BOOKED",
                    "Visited with her husband, took a prospectus. Coming back Saturday with Diya."),
            new Enquiry("PHONE_OFFICE", "Suresh Pillai", "99001 22334", "Kabir", "Grade 4", "APPLIED",
                    "Moving from Mysuru in May. Application form and transfer certificate received."),
            new Enquiry("WEBSITE", "Kavitha Rao", "98450 11223", "Meera", "LKG", "NEW",
                    "Asked whether LKG admissions are open and what the age limit is."),
            new Enquiry("PHONE_OFFICE", "Imran Khan", "99004 45566", "Zoya", "Grade 6", "CONTACTED",
                    "Called back, explained the bus routes. Wants the fee structure on email."),
            new Enquiry("WALK_IN", "Joseph Mathew", "98860 77881", "Aaron", "Grade 2", "NEW",
                    "Came in at closing time. Asked about the Saturday activity clubs."),
            new Enquiry("WEBSITE", "Ritu Malhotra", "98455 30012", "Kiara", "Grade 3", "NOT_JOINING",
                    "Chose a school nearer home."));

    public record Notice(String grade, String title, String content, int daysAgo) {}

    public static final List<Notice> NOTICES = List.of(
            new Notice("ALL", "Annual Sports Day on the 18th",
                    "Events run from 8am on the main ground. Students come in house colours. Parents are welcome from 9am.", 1),
            new Notice("ALL", "Parent-teacher meeting this Saturday",
                    "Meet your child's class teacher between 9am and 12pm. No appointment needed.", 3),
            new Notice("Grade 6", "Grade 6 science fair entries close Friday",
                    "Bring your project outline to Ms Joshi before Friday lunchtime. Working models and posters are both welcome.", 5));

    /** What Arjun's parent set up at home. */
    public record DailyHabit(String title, String emoji, int xpPerDay, int targetDays) {}

    public static final List<DailyHabit> DAILY_HABITS = List.of(
            new DailyHabit("Read for 20 minutes", "📚", 10, 14),
            new DailyHabit("Practise tabla", "🥁", 15, 21),
            new DailyHabit("30 minutes of outdoor play", "⚽", 10, 14));

    public record HomeQuest(String title, String description, int xp) {}

    public static final List<HomeQuest> HOME_QUESTS = List.of(
            new HomeQuest("Make your bed", "Every morning before school, all week.", 20),
            new HomeQuest("Help set the dinner table", "Plates, glasses and spoons for everyone.", 15),
            new HomeQuest("Water the plants", "Balcony plants, Wednesday and Sunday.", 10));

    public record StoreItem(String title, int cost) {}

    public static final List<StoreItem> STORE = List.of(
            new StoreItem("Extra 30 minutes of screen time", 60),
            new StoreItem("Pizza night", 150),
            new StoreItem("Trip to the science museum", 400));

    /** Recognition the class teacher has given in Grade 6 A. */
    public record Praise(int pupil, String badge, String reason) {}

    public static final List<Praise> PRAISE = List.of(
            new Praise(0, "STAR_OF_THE_DAY", "Explained equivalent fractions to the whole class"),
            new Praise(0, "THOROUGH_WORK", "Showed every step in the fractions worksheet"),
            new Praise(1, "SPOKE_UP", "Made a strong point in the class debate"),
            new Praise(3, "MOST_IMPROVED", "Big jump in the weekly spelling test"));

    /** Deterministic spread in [0, bound), so the demo school is the same every build. */
    static int spread(int bound, String... parts) {
        return Math.floorMod(String.join("|", parts).hashCode(), bound);
    }
}
