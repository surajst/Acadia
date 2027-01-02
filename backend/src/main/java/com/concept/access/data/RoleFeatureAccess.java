package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * One school's choice for one role and one menu item: off or view only.
 *
 * <p>Only limits are stored. No row means the role has what it has always had,
 * so a school that never opens the roles screen has no rows and nothing changes
 * for it. Like UserHomeScreen, it carries a tenant but no academic year: a
 * permission set in March should still hold in June.
 */
@Entity
@Table(name = "role_feature_access")
public class RoleFeatureAccess {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "role", nullable = false, length = 32)
    private String role;

    @Column(name = "feature_key", nullable = false, length = 64)
    private String featureKey;

    @Column(name = "access_level", nullable = false, length = 16)
    private String accessLevel;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private UUID updatedBy;

    protected RoleFeatureAccess() {
    }

    public RoleFeatureAccess(UUID tenantId, String role, String featureKey, String accessLevel,
                             Instant updatedAt, UUID updatedBy) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.role = role;
        this.featureKey = featureKey;
        this.accessLevel = accessLevel;
        this.updatedAt = updatedAt;
        this.updatedBy = updatedBy;
    }

    public UUID getTenantId() { return tenantId; }
    public String getRole() { return role; }
    public String getFeatureKey() { return featureKey; }
    public String getAccessLevel() { return accessLevel; }
}
