package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import com.concept.shared.data.ClassSection;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** The school's classes, read to say which grades it teaches and to place an admitted child. */
@Repository
public interface AdmissionClassSectionRepository extends TenantScopedRepository<ClassSection, UUID> {

    List<ClassSection> findByTenantId(UUID tenantId);
}
