package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Something a nursery teacher saw a child do, in one development area. */
@Entity
@Table(name = "nursery_observation")
public class Observation {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "area", nullable = false, length = 32)
    private String area;

    @Column(name = "observed_on", nullable = false)
    private LocalDate observedOn;

    @Column(name = "note", nullable = false, length = 600)
    private String note;

    @Column(name = "photo_display_key", length = 300)
    private String photoDisplayKey;

    @Column(name = "photo_thumb_key", length = 300)
    private String photoThumbKey;

    @Column(name = "shared_with_parents", nullable = false)
    private boolean sharedWithParents;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Observation() {
    }

    public Observation(UUID id, UUID tenantId, UUID studentId, String area, LocalDate observedOn, String note,
                       String photoDisplayKey, String photoThumbKey, boolean sharedWithParents, UUID createdBy,
                       Instant createdAt) {
        this.id = id;
        this.tenantId = tenantId;
        this.studentId = studentId;
        this.area = area;
        this.observedOn = observedOn;
        this.note = note;
        this.photoDisplayKey = photoDisplayKey;
        this.photoThumbKey = photoThumbKey;
        this.sharedWithParents = sharedWithParents;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
    }

    public UUID getId() { return id; }
    public UUID getTenantId() { return tenantId; }
    public UUID getStudentId() { return studentId; }
    public String getArea() { return area; }
    public LocalDate getObservedOn() { return observedOn; }
    public String getNote() { return note; }
    public String getPhotoDisplayKey() { return photoDisplayKey; }
    public String getPhotoThumbKey() { return photoThumbKey; }
    public boolean isSharedWithParents() { return sharedWithParents; }
    public UUID getCreatedBy() { return createdBy; }
}
