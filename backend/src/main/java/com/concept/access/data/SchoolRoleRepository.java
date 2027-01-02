package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SchoolRoleRepository extends JpaRepository<SchoolRole, UUID> {

    List<SchoolRole> findByTenantIdOrderByNameAsc(UUID tenantId);

    Optional<SchoolRole> findByIdAndTenantId(UUID id, UUID tenantId);

    boolean existsByTenantIdAndNameIgnoreCase(UUID tenantId, String name);
}
