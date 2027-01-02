package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.util.UUID;

/** One page turned on in a custom role, at view only or full. Pages with no row are off. */
@Entity
@Table(name = "school_role_access")
public class SchoolRoleAccess {

    @Id
    private UUID id;

    @Column(name = "role_id", nullable = false)
    private UUID roleId;

    @Column(name = "feature_key", nullable = false, length = 64)
    private String featureKey;

    @Column(name = "access_level", nullable = false, length = 16)
    private String accessLevel;

    protected SchoolRoleAccess() {
    }

    public SchoolRoleAccess(UUID roleId, String featureKey, String accessLevel) {
        this.id = UUID.randomUUID();
        this.roleId = roleId;
        this.featureKey = featureKey;
        this.accessLevel = accessLevel;
    }

    public UUID getRoleId() { return roleId; }
    public String getFeatureKey() { return featureKey; }
    public String getAccessLevel() { return accessLevel; }
}
