package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface RoleFeatureAccessRepository extends JpaRepository<RoleFeatureAccess, UUID> {

    List<RoleFeatureAccess> findByTenantId(UUID tenantId);

    /** Clears one role's choices in one school, before the new set is written. */
    @Modifying
    @Query("delete from RoleFeatureAccess r where r.tenantId = :tenantId and r.role = :role")
    void deleteByTenantIdAndRole(@Param("tenantId") UUID tenantId, @Param("role") String role);
}
