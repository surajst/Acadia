package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface UserFeatureAccessRepository extends JpaRepository<UserFeatureAccess, UUID> {

    List<UserFeatureAccess> findByUserIdAndTenantId(UUID userId, UUID tenantId);

    List<UserFeatureAccess> findByTenantId(UUID tenantId);

    /** Clears one person's exceptions, before the new set is written or when their role changes. */
    @Modifying
    @Query("delete from UserFeatureAccess a where a.userId = :userId and a.tenantId = :tenantId")
    void deleteByUserIdAndTenantId(@Param("userId") UUID userId, @Param("tenantId") UUID tenantId);
}
