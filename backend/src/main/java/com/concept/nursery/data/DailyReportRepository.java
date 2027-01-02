package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DailyReportRepository extends JpaRepository<DailyReport, UUID> {

    List<DailyReport> findByTenantIdAndReportDateAndStudentIdIn(UUID tenantId, LocalDate reportDate,
                                                                Collection<UUID> studentIds);

    Optional<DailyReport> findByTenantIdAndStudentIdAndReportDate(UUID tenantId, UUID studentId, LocalDate reportDate);

    /** A child's sent reports from a day onwards, newest first: the parent's list. */
    List<DailyReport> findByTenantIdAndStudentIdAndReportDateGreaterThanEqualAndSentAtIsNotNullOrderByReportDateDesc(
            UUID tenantId, UUID studentId, LocalDate from);
}
