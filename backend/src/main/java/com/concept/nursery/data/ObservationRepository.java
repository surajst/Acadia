package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ObservationRepository extends JpaRepository<Observation, UUID> {

    List<Observation> findByTenantIdAndStudentIdOrderByObservedOnDescCreatedAtDesc(UUID tenantId, UUID studentId);

    List<Observation> findByTenantIdAndStudentIdAndObservedOnBetweenOrderByObservedOnAsc(
            UUID tenantId, UUID studentId, LocalDate from, LocalDate to);

    List<Observation> findByTenantIdAndStudentIdIn(UUID tenantId, Collection<UUID> studentIds);

    Optional<Observation> findByIdAndTenantId(UUID id, UUID tenantId);
}
