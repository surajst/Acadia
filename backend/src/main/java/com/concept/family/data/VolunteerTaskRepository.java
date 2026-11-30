package com.concept.family.data;

import com.concept.common.TenantScopedRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface VolunteerTaskRepository extends TenantScopedRepository<VolunteerTask, UUID> {

    List<VolunteerTask> findByStudentIdAndTenantIdOrderByCreatedAtDesc(UUID studentId, UUID tenantId);

    long countByStudentIdAndTenantIdAndStatus(UUID studentId, UUID tenantId, String status);

    long countByStudentIdAndTenantIdAndCreatedAtAfter(UUID studentId, UUID tenantId, Instant after);
}
