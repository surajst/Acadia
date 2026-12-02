package com.concept.family.data;

import com.concept.common.TenantScopedRepository;

import java.util.List;
import java.util.UUID;

public interface DailyQuestRepository extends TenantScopedRepository<DailyQuest, UUID> {

    List<DailyQuest> findByStudentIdAndTenantIdOrderByCreatedAtDesc(UUID studentId, UUID tenantId);

    long countByStudentIdAndTenantIdAndStatus(UUID studentId, UUID tenantId, String status);
}
