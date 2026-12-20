package com.concept.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "tenants")
public class Tenant {

    @Id
    private UUID id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String subdomain;

    @Column(name = "is_active", nullable = false)
    private boolean isActive;

    // Nullable so ALTER TABLE succeeds against existing rows without a migration
    // backfill step; a null tier is treated as FULL_SMS everywhere it's read
    // (see getEffectiveTier()).
    @Enumerated(EnumType.STRING)
    private TenantTier tier;

    /**
     * What kind of school this is -- decides vocabulary and visible modules.
     * Null means SECONDARY: every tenant that predates this column is a
     * conventional school, and {@link #getSchoolType()} resolves it so callers
     * never have to null-check.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "school_type", length = 20)
    private SchoolType schoolType;

    /** School or family; see {@link TenantKind}. Every tenant before families was a school. */
    @Enumerated(EnumType.STRING)
    @Column(name = "account_kind", length = 20, nullable = false)
    private TenantKind kind = TenantKind.SCHOOL;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // Nullable so existing tenants (pre-dating this flag) aren't unexpectedly
    // routed into the setup wizard — null is treated as "already onboarded"
    // (see getEffectiveOnboardingCompleted()). New tenants set this false
    // explicitly at creation.
    @Column(name = "onboarding_completed")
    private Boolean onboardingCompleted;

    /**
     * ACADIA's own demo school: fictional data shown to prospective schools.
     * Only a demo tenant may be wiped and rebuilt from inside the app.
     */
    @Column(name = "is_demo", nullable = false)
    private boolean demo;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSubdomain() { return subdomain; }
    public void setSubdomain(String subdomain) { this.subdomain = subdomain; }

    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }

    public TenantTier getTier() { return tier; }
    public void setTier(TenantTier tier) { this.tier = tier; }

    public TenantTier getEffectiveTier() { return tier != null ? tier : TenantTier.FULL_SMS; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public boolean isDemo() { return demo; }
    public void setDemo(boolean demo) { this.demo = demo; }

    public Boolean getOnboardingCompleted() { return onboardingCompleted; }
    public void setOnboardingCompleted(Boolean onboardingCompleted) { this.onboardingCompleted = onboardingCompleted; }

    public boolean getEffectiveOnboardingCompleted() {
        return onboardingCompleted == null || onboardingCompleted;
    }

    /** Never null: an unset type means a conventional school. */
    public SchoolType getSchoolType() {
        return schoolType == null ? SchoolType.SECONDARY : schoolType;
    }

    public void setSchoolType(SchoolType schoolType) {
        this.schoolType = schoolType;
    }

    public TenantKind getKind() { return kind == null ? TenantKind.SCHOOL : kind; }
    public void setKind(TenantKind kind) { this.kind = kind; }
    public boolean isFamily() { return getKind() == TenantKind.FAMILY; }
}
