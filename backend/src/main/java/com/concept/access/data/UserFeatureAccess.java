package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** One staff member's exception to their role for one menu item. No row: they follow their role. */
@Entity
@Table(name = "user_feature_access")
public class UserFeatureAccess {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "feature_key", nullable = false, length = 64)
    private String featureKey;

    @Column(name = "access_level", nullable = false, length = 16)
    private String accessLevel;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by")
    private UUID updatedBy;

    protected UserFeatureAccess() {
    }

    public UserFeatureAccess(UUID tenantId, UUID userId, String featureKey, String accessLevel,
                             Instant updatedAt, UUID updatedBy) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.userId = userId;
        this.featureKey = featureKey;
        this.accessLevel = accessLevel;
        this.updatedAt = updatedAt;
        this.updatedBy = updatedBy;
    }

    public UUID getUserId() { return userId; }
    public String getFeatureKey() { return featureKey; }
    public String getAccessLevel() { return accessLevel; }
}
