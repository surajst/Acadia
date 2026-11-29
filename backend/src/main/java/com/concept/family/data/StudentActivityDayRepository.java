package com.concept.family.data;

import com.concept.common.TenantScopedRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface StudentActivityDayRepository extends TenantScopedRepository<StudentActivityDay, UUID> {

    boolean existsByStudentIdAndDay(UUID studentId, LocalDate day);

    List<StudentActivityDay> findByStudentIdAndTenantIdOrderByDayDesc(UUID studentId, UUID tenantId);
}
