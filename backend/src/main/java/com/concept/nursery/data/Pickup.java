package com.concept.nursery.data;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** One nursery child's arrival and collection on one day. */
@Entity
@Table(name = "nursery_pickup")
public class Pickup {

    @Id
    private UUID id;

    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    @Column(name = "student_id", nullable = false)
    private UUID studentId;

    @Column(name = "pickup_date", nullable = false)
    private LocalDate day;

    @Column(name = "arrived_at")
    private Instant arrivedAt;

    @Column(name = "arrived_by")
    private UUID arrivedBy;

    @Column(name = "collected_at")
    private Instant collectedAt;

    @Column(name = "collector_kind", length = 16)
    private String collectorKind;

    @Column(name = "collector_ref")
    private UUID collectorRef;

    @Column(name = "collector_name", length = 120)
    private String collectorName;

    @Column(name = "collector_relation", length = 60)
    private String collectorRelation;

    @Column(name = "released_by")
    private UUID releasedBy;

    @Column(name = "note", length = 300)
    private String note;

    protected Pickup() {
    }

    public Pickup(UUID tenantId, UUID studentId, LocalDate day) {
        this.id = UUID.randomUUID();
        this.tenantId = tenantId;
        this.studentId = studentId;
        this.day = day;
    }

    public void arrive(Instant at, UUID by) {
        this.arrivedAt = at;
        this.arrivedBy = by;
    }

    public void clearArrival() {
        this.arrivedAt = null;
        this.arrivedBy = null;
    }

    public void collect(Instant at, String kind, UUID ref, String name, String relation, UUID by, String note) {
        this.collectedAt = at;
        this.collectorKind = kind;
        this.collectorRef = ref;
        this.collectorName = name;
        this.collectorRelation = relation;
        this.releasedBy = by;
        this.note = note;
    }

    public void clearCollection() {
        collect(null, null, null, null, null, null, null);
    }

    public UUID getStudentId() { return studentId; }
    public LocalDate getDay() { return day; }
    public Instant getArrivedAt() { return arrivedAt; }
    public UUID getArrivedBy() { return arrivedBy; }
    public Instant getCollectedAt() { return collectedAt; }
    public String getCollectorKind() { return collectorKind; }
    public String getCollectorName() { return collectorName; }
    public String getCollectorRelation() { return collectorRelation; }
    public UUID getReleasedBy() { return releasedBy; }
    public String getNote() { return note; }
}
