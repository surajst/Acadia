package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/**
 * The page one person chose to start on.
 *
 * <p>Not a BaseTenantEntity: a preference about where you like to start is not
 * tied to an academic year, and carrying a year id would reset everyone's
 * choice every June. The tenant is still stored, and every lookup filters on
 * it.
 */
@Entity
@Table(name = "user_home_screen")
public class UserHomeScreen {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** A {@code Feature} name. Kept as text so an item renamed or removed later reads as "no choice", not an error. */
    @Column(name = "feature_key", nullable = false, length = 64)
    private String featureKey;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected UserHomeScreen() {
    }

    public UserHomeScreen(UUID userId, UUID tenantId, String featureKey, Instant updatedAt) {
        this.userId = userId;
        this.tenantId = tenantId;
        this.featureKey = featureKey;
        this.updatedAt = updatedAt;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getTenantId() {
        return tenantId;
    }

    public String getFeatureKey() {
        return featureKey;
    }

    public void choose(String featureKey, Instant when) {
        this.featureKey = featureKey;
        this.updatedAt = when;
    }
}
