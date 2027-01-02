package com.concept.nursery.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PickupRepository extends JpaRepository<Pickup, UUID> {

    List<Pickup> findByTenantIdAndDayAndStudentIdIn(UUID tenantId, LocalDate day, Collection<UUID> studentIds);

    Optional<Pickup> findByTenantIdAndStudentIdAndDay(UUID tenantId, UUID studentId, LocalDate day);
}
