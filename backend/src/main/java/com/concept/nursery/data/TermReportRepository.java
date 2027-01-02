package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TermReportRepository extends JpaRepository<TermReport, UUID> {

    List<TermReport> findByTenantIdAndStudentIdOrderByPeriodFromDesc(UUID tenantId, UUID studentId);

    Optional<TermReport> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndStudentIdAndTitleIgnoreCase(UUID tenantId, UUID studentId, String title);
}
