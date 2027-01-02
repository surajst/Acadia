package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

public interface ClassDayRepository extends JpaRepository<ClassDay, UUID> {

    Optional<ClassDay> findByTenantIdAndClassSectionIdAndReportDate(UUID tenantId, UUID classSectionId,
                                                                    LocalDate reportDate);
}
