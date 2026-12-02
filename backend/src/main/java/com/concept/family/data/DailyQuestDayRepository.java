package com.concept.family.data;

import com.concept.common.TenantScopedRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DailyQuestDayRepository extends TenantScopedRepository<DailyQuestDay, UUID> {

    List<DailyQuestDay> findByDailyQuestIdInAndTenantId(Collection<UUID> dailyQuestIds, UUID tenantId);

    Optional<DailyQuestDay> findByDailyQuestIdAndQuestDayAndTenantId(UUID dailyQuestId, LocalDate questDay, UUID tenantId);

    List<DailyQuestDay> findByStudentIdAndTenantIdAndStatus(UUID studentId, UUID tenantId, String status);
}
