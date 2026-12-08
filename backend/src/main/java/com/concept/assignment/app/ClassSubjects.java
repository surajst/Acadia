package com.concept.assignment.app;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.concept.academics.data.Subject;
import com.concept.academics.data.SubjectRepository;
import com.concept.assignment.data.SubjectAssignment;
import com.concept.assignment.data.SubjectAssignmentRepository;
import com.concept.shared.data.ClassSection;

/**
 * The subjects a class studies, each with the teacher(s) who teach it there.
 *
 * <p>An assignment carries a subject's display name ("Social Science"); the
 * school's catalogue gives the same subject its code (SOCIAL_SCIENCE), colour
 * and order. They are joined with {@link TeachingScope#sameSubject}, the one
 * rule for "these two spellings are one subject". An assignment naming a
 * subject the catalogue doesn't have still counts -- the class studies it --
 * under a code made from its name.
 *
 * <p>Returns plain records: callers never see an entity.
 */
@Service
public class ClassSubjects {

    /** One subject a class studies. {@code code} is the catalogue code tasks carry. */
    public record ClassSubject(String code, String name, String colorHex, int sortOrder, List<TeacherRef> teachers) {}

    /** A teacher of that subject in that class. {@code userId} is the id messaging uses. */
    public record TeacherRef(UUID userId, String name) {}

    private final SubjectRepository subjects;
    private final SubjectAssignmentRepository assignments;

    public ClassSubjects(SubjectRepository subjects, SubjectAssignmentRepository assignments) {
        this.subjects = subjects;
        this.assignments = assignments;
    }

    @Transactional(readOnly = true)
    public List<ClassSubject> forClass(ClassSection section, UUID tenantId) {
        if (section == null || tenantId == null) return List.of();
        List<Subject> catalogue = subjects.findByTenantIdOrderBySortOrderAsc(tenantId);

        Map<String, String> names = new LinkedHashMap<>();
        Map<String, String> colours = new LinkedHashMap<>();
        Map<String, Integer> order = new LinkedHashMap<>();
        Map<String, List<TeacherRef>> teachers = new LinkedHashMap<>();
        for (SubjectAssignment a : assignments.findByClassSection(section)) {
            String name = a.getSubjectName();
            if (name == null || name.isBlank() || !tenantId.equals(a.getTenantId())) continue;
            Subject known = catalogue.stream()
                    .filter(s -> TeachingScope.sameSubject(s.getCode(), name) || TeachingScope.sameSubject(s.getDisplayName(), name))
                    .findFirst().orElse(null);
            String code = known != null ? known.getCode() : codeFor(name);
            names.putIfAbsent(code, known != null ? known.getDisplayName() : name.trim());
            colours.putIfAbsent(code, known != null ? known.getColorHex() : null);
            order.putIfAbsent(code, known != null ? known.getSortOrder() : Integer.MAX_VALUE);
            List<TeacherRef> list = teachers.computeIfAbsent(code, k -> new ArrayList<>());
            if (a.getTeacher() != null && list.stream().noneMatch(t -> t.userId().equals(a.getTeacher().getId()))) {
                list.add(new TeacherRef(a.getTeacher().getId(), a.getTeacher().getFullName()));
            }
        }

        return names.keySet().stream()
                .map(code -> new ClassSubject(code, names.get(code), colours.get(code), order.get(code), List.copyOf(teachers.get(code))))
                .sorted(Comparator.comparingInt(ClassSubject::sortOrder).thenComparing(ClassSubject::name))
                .toList();
    }

    /** "Moral Science" → MORAL_SCIENCE, the shape a catalogue code takes. */
    static String codeFor(String name) {
        return name.trim().toUpperCase(java.util.Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
    }
}
