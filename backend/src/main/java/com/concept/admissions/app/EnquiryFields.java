package com.concept.admissions.app;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The enquiry details out of whatever the agent collected.
 *
 * <p>Each school's agent is set up by hand, so the same detail arrives as
 * {@code parent_name}, {@code parentName} or {@code Guardian Name}. Keys are
 * compared with case, spaces and punctuation removed, against a short list of
 * names per detail. The caller's own number stands in when the agent did not
 * ask for one -- it is the number the school would ring back anyway.
 */
public record EnquiryFields(String parentName, String phone, String childName,
                            String classWanted, String currentSchool) {

    private static final List<String> PARENT = List.of("parentname", "guardianname", "callername", "fathername", "mothername", "name");
    private static final List<String> PHONE = List.of("phone", "phonenumber", "contactnumber", "mobile", "mobilenumber", "contact");
    private static final List<String> CHILD = List.of("childname", "studentname", "childsname", "wardname", "kidname");
    private static final List<String> CLASS = List.of("classwanted", "class", "grade", "admissionclass", "classapplying",
            "classapplyingfor", "classforadmission", "gradewanted", "standard");
    private static final List<String> SCHOOL = List.of("currentschool", "previousschool", "presentschool", "existingschool");

    public static EnquiryFields from(CallReport report) {
        Map<String, String> byKey = new java.util.HashMap<>();
        report.extracted().forEach((k, v) -> byKey.putIfAbsent(normalise(k), v));
        String phone = pick(byKey, PHONE);
        if (phone == null) phone = report.fromNumber();
        return new EnquiryFields(
                clip(pick(byKey, PARENT), 200),
                clip(phone, 40),
                clip(pick(byKey, CHILD), 200),
                clip(pick(byKey, CLASS), 100),
                clip(pick(byKey, SCHOOL), 200));
    }

    static String normalise(String key) {
        return key == null ? "" : key.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private static String pick(Map<String, String> byKey, List<String> names) {
        for (String n : names) {
            String v = byKey.get(n);
            if (v != null && !v.isBlank()) return v.trim();
        }
        return null;
    }

    static String clip(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() <= max ? t : t.substring(0, max);
    }
}
