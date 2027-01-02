package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** That one staff member is in a custom role. No row: they have their account's own role. */
@Entity
@Table(name = "user_school_role")
public class UserSchoolRole {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "role_id", nullable = false)
    private UUID roleId;

    @Column(name = "assigned_at", nullable = false)
    private Instant assignedAt;

    @Column(name = "assigned_by")
    private UUID assignedBy;

    protected UserSchoolRole() {
    }

    public UserSchoolRole(UUID userId, UUID tenantId, UUID roleId, Instant assignedAt, UUID assignedBy) {
        this.userId = userId;
        this.tenantId = tenantId;
        this.roleId = roleId;
        this.assignedAt = assignedAt;
        this.assignedBy = assignedBy;
    }

    public UUID getUserId() { return userId; }
    public UUID getTenantId() { return tenantId; }
    public UUID getRoleId() { return roleId; }
}
