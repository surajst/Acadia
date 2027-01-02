package com.concept.access.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** A role one school made for itself. Its pages are in {@link SchoolRoleAccess}. */
@Entity
@Table(name = "school_role")
public class SchoolRole {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "name", nullable = false, length = 60)
    private String name;

    @Column(name = "reach", nullable = false, length = 16)
    private String reach;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SchoolRole() {
    }

    public SchoolRole(UUID tenantId, String name, String reach, Instant now, UUID createdBy) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.name = name;
        this.reach = reach;
        this.createdAt = now;
        this.createdBy = createdBy;
        this.updatedAt = now;
    }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public String getName() { return name; }
    public String getReach() { return reach; }

    public void rename(String name, Instant now) {
        this.name = name;
        this.updatedAt = now;
    }

    public void touch(Instant now) {
        this.updatedAt = now;
    }
}
