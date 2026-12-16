package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import com.concept.shared.data.Student;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** Finds the student an admitted enquiry became, and checks a roll number is free in that class first. */
@Repository
public interface AdmissionStudentRepository extends TenantScopedRepository<Student, UUID> {

    List<Student> findByTenantIdAndRollNumberAndClassSection_Id(UUID tenantId, String rollNumber, UUID classSectionId);
}
