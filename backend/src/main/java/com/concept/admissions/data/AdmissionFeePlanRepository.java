package com.concept.admissions.data;

import com.concept.common.TenantScopedRepository;
import com.concept.fees.data.FeePlan;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** The school's annual fee per grade, read so the calling agent quotes what the fee ledger bills. */
@Repository
public interface AdmissionFeePlanRepository extends TenantScopedRepository<FeePlan, UUID> {

    List<FeePlan> findByTenantIdAndAcademicYearIdOrderByGradeLevelAsc(UUID tenantId, UUID academicYearId);
}
