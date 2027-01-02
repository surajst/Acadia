package com.concept.nursery.app;

import com.concept.assignment.data.SubjectAssignment;
import com.concept.assignment.data.SubjectAssignmentRepository;
import com.concept.nursery.domain.EarlyYears;
import com.concept.shared.data.ClassSection;
import com.concept.shared.data.ClassSectionRepository;
import com.concept.shared.data.Student;
import com.concept.shared.data.StudentRepository;
import com.concept.tenant.Tenant;
import com.concept.tenant.TenantRepository;
import com.concept.user.User;
import com.concept.user.UserRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Which nursery classes -- and so which children -- a member of staff works
 * with. Shared by every nursery feature, so the daily report and pick-up can
 * never disagree about who may act for a child.
 *
 * <p>Admins have every early-years class in the school. A teacher has the
 * early-years classes they are assigned to or are class teacher of.
 */
@Service
public class NurseryClasses {

    private final ClassSectionRepository sections;
    private final StudentRepository students;
    private final SubjectAssignmentRepository assignments;
    private final TenantRepository tenants;

    public NurseryClasses(ClassSectionRepository sections, StudentRepository students,
                          SubjectAssignmentRepository assignments, TenantRepository tenants) {
        this.sections = sections;
        this.students = students;
        this.assignments = assignments;
        this.tenants = tenants;
    }

    @Transactional(readOnly = true)
    public List<ClassSection> classesFor(User caller) {
        UUID tenantId = caller.getTenantId();
        String type = schoolType(tenantId);
        if (!EarlyYears.schoolHasEarlyYears(type)) {
            return List.of();
        }
        List<ClassSection> all = sections.findByTenantId(tenantId).stream()
                .filter(c -> EarlyYears.covers(type, c.getGradeName()))
                .toList();
        if (caller.getRole() == UserRole.ADMIN || caller.getRole() == UserRole.PRINCIPAL) {
            return sorted(all);
        }
        Set<UUID> assigned = assignments.findByTeacher(caller).stream()
                .map(SubjectAssignment::getClassSection)
                .filter(Objects::nonNull)
                .map(ClassSection::getId)
                .collect(Collectors.toSet());
        return sorted(all.stream()
                .filter(c -> assigned.contains(c.getId()) || caller.getId().equals(c.getTeacherId()))
                .toList());
    }

    /** The class's children, by first name. */
    @Transactional(readOnly = true)
    public List<Student> roster(ClassSection section) {
        List<Student> list = new ArrayList<>(students.findByClassSectionId(section.getId()));
        list.sort(Comparator.comparing((Student s) -> String.valueOf(s.getFirstName()).toLowerCase())
                .thenComparing(s -> String.valueOf(s.getLastName()).toLowerCase()));
        return list;
    }

    /** The child, if they are in one of this person's nursery classes. */
    @Transactional(readOnly = true)
    public java.util.Optional<Student> childFor(User caller, UUID studentId) {
        if (studentId == null) {
            return java.util.Optional.empty();
        }
        Set<UUID> mine = classesFor(caller).stream().map(ClassSection::getId).collect(Collectors.toSet());
        return students.findByIdAndTenantId(studentId, caller.getTenantId())
                .filter(s -> s.getClassSection() != null && mine.contains(s.getClassSection().getId()));
    }

    @Transactional(readOnly = true)
    public boolean isEarlyYears(Student s) {
        return s.getClassSection() != null
                && EarlyYears.covers(schoolType(s.getTenantId()), s.getClassSection().getGradeName());
    }

    public static String label(ClassSection c) {
        String section = c.getSectionName();
        return c.getGradeName() + (section == null || section.isBlank() ? "" : " " + section);
    }

    private String schoolType(UUID tenantId) {
        return tenantId == null ? null
                : tenants.findById(tenantId).map(Tenant::getSchoolType).map(Enum::name).orElse(null);
    }

    private static List<ClassSection> sorted(List<ClassSection> list) {
        return list.stream().sorted(Comparator.comparing(NurseryClasses::label)).toList();
    }
}
