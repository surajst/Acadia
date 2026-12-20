package com.concept.demoschool.data;

import com.concept.common.TenantScopedRepository;
import com.concept.shared.data.Student;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** Finds the pupils the builder just registered, by class, to mark and bill them. */
@Repository
public interface DemoStudentRepository extends TenantScopedRepository<Student, UUID> {

    List<Student> findByTenantIdAndClassSection_IdOrderByRollNumberAsc(UUID tenantId, UUID classSectionId);
}
