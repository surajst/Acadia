package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserSchoolRoleRepository extends JpaRepository<UserSchoolRole, UUID> {

    Optional<UserSchoolRole> findByUserIdAndTenantId(UUID userId, UUID tenantId);

    List<UserSchoolRole> findByTenantId(UUID tenantId);

    List<UserSchoolRole> findByRoleId(UUID roleId);

    long countByRoleId(UUID roleId);
}
