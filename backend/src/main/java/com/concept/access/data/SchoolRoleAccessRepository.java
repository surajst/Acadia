package com.concept.access.data;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface SchoolRoleAccessRepository extends JpaRepository<SchoolRoleAccess, UUID> {

    List<SchoolRoleAccess> findByRoleId(UUID roleId);

    List<SchoolRoleAccess> findByRoleIdIn(Collection<UUID> roleIds);

    @Modifying
    @Query("delete from SchoolRoleAccess a where a.roleId = :roleId")
    void deleteByRoleId(@Param("roleId") UUID roleId);
}
