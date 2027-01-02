package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface UserHomeScreenRepository extends JpaRepository<UserHomeScreen, UUID> {

    /** Always by user and school together, so a stale id from another school finds nothing. */
    Optional<UserHomeScreen> findByUserIdAndTenantId(UUID userId, UUID tenantId);
}
